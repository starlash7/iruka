// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/// @title Iruka ledger anchor, pearl shop and creator payouts
/// @notice Stores Merkle roots of the off-chain pearl ledger in contiguous sequence ranges, receives
/// pearl purchases in BNB or USDT, and pays creators the USDT recorded for them in an anchored root.
/// No user id, email or chat content is ever passed to this contract.
contract IrukaLedger {
    /// @dev One creator settlement leaf plus where to find it. `payout` is in payToken units.
    struct Settlement {
        uint256 checkpointIndex;
        uint64 fromSeq;
        uint64 toSeq;
        bytes32 workTag;
        uint256 spent;
        uint256 paidSpent;
        uint256 payout;
        bytes32[] proof;
    }

    struct Checkpoint {
        uint64 fromSeq; // exclusive
        uint64 toSeq; // inclusive
        bytes32 root;
        uint32 leafCount;
        uint64 timestamp;
    }

    address public owner;
    address public keeper;
    address payable public treasury;
    bool public paused;
    uint64 public lastToSeq;
    Checkpoint[] private _checkpoints;
    mapping(bytes32 => bool) public paidOrders;

    IERC20 public immutable payToken;
    /// @notice Part of every USDT purchase that stays here to pay creators, in 1/10000.
    uint16 public immutable creatorBps;
    mapping(bytes32 => bool) public claimed;
    bytes32 private immutable _domainSeparator;
    bytes32 private constant CLAIM_TYPEHASH = keccak256("Claim(bytes32 creatorTag,address wallet,uint256 deadline)");

    event CheckpointCommitted(uint256 indexed index, uint64 fromSeq, uint64 toSeq, bytes32 root, uint32 leafCount);
    /// @dev `token` is the zero address when BNB was paid.
    event PearlPurchased(bytes32 indexed orderId, address indexed payer, address token, uint256 value);
    event SettlementPaid(bytes32 indexed leaf, bytes32 indexed creatorTag, address indexed wallet, uint256 amount);
    event PoolWithdrawn(address to, uint256 amount);
    event KeeperChanged(address keeper);
    event TreasuryChanged(address treasury);
    event PausedChanged(bool paused);
    event OwnershipTransferred(address owner);

    error NotOwner();
    error NotKeeper();
    error Paused();
    error SequenceGap(uint64 expected, uint64 actual);
    error InvalidCheckpoint();
    error InvalidPurchase();
    error OrderAlreadyPaid(bytes32 orderId);
    error TransferFailed();
    error ZeroAddress();
    error InvalidShare();
    error InvalidClaim();
    error AlreadyClaimed(bytes32 leaf);

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address keeper_, address payable treasury_, address payToken_, uint16 creatorBps_) {
        if (keeper_ == address(0) || treasury_ == address(0) || payToken_ == address(0)) revert ZeroAddress();
        if (creatorBps_ > 10_000) revert InvalidShare();
        payToken = IERC20(payToken_);
        creatorBps = creatorBps_;
        _domainSeparator = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("IrukaLedger"),
                keccak256("1"),
                block.chainid,
                address(this)
            )
        );
        owner = msg.sender;
        keeper = keeper_;
        treasury = treasury_;
    }

    /// @notice Anchors ledger entries in (fromSeq, toSeq]. Ranges must be contiguous.
    function commitCheckpoint(uint64 fromSeq, uint64 toSeq, bytes32 root, uint32 leafCount)
        external
        returns (uint256 index)
    {
        if (msg.sender != keeper) revert NotKeeper();
        if (paused) revert Paused();
        if (fromSeq != lastToSeq) revert SequenceGap(lastToSeq, fromSeq);
        if (toSeq <= fromSeq || root == bytes32(0) || leafCount == 0) revert InvalidCheckpoint();
        index = _checkpoints.length;
        _checkpoints.push(Checkpoint(fromSeq, toSeq, root, leafCount, uint64(block.timestamp)));
        lastToSeq = toSeq;
        emit CheckpointCommitted(index, fromSeq, toSeq, root, leafCount);
    }

    /// @notice Pays for a server-issued pearl order in BNB. Funds go straight to the treasury.
    function purchase(bytes32 orderId) external payable {
        _recordPurchase(orderId, address(0), msg.value);
        (bool ok,) = treasury.call{value: msg.value}("");
        if (!ok) revert TransferFailed();
    }

    /// @notice Pays for a server-issued pearl order in USDT. The creator part stays in this contract.
    function purchaseWithToken(bytes32 orderId, uint256 amount) external {
        _recordPurchase(orderId, address(payToken), amount);
        uint256 creatorPart = amount * creatorBps / 10_000;
        _pull(address(this), creatorPart);
        _pull(treasury, amount - creatorPart);
    }

    /// @notice Pays anchored settlements to `wallet`. The keeper signs which wallet a creator chose; the
    /// amounts come only from leaves inside an anchored root, and each leaf is paid once.
    function claim(
        bytes32 creatorTag,
        address wallet,
        uint256 deadline,
        bytes calldata signature,
        Settlement[] calldata items
    ) external returns (uint256 total) {
        if (paused) revert Paused();
        if (wallet == address(0) || block.timestamp > deadline || items.length == 0) revert InvalidClaim();
        bytes32 structHash = keccak256(abi.encode(CLAIM_TYPEHASH, creatorTag, wallet, deadline));
        if (_recover(keccak256(abi.encodePacked("\x19\x01", _domainSeparator, structHash)), signature) != keeper) {
            revert InvalidClaim();
        }
        for (uint256 i = 0; i < items.length; i++) {
            Settlement calldata item = items[i];
            bytes32 leaf = settlementLeaf(creatorTag, item);
            if (claimed[leaf]) revert AlreadyClaimed(leaf);
            if (item.checkpointIndex >= _checkpoints.length) revert InvalidClaim();
            if (_rootOf(leaf, item.proof) != _checkpoints[item.checkpointIndex].root) revert InvalidClaim();
            claimed[leaf] = true;
            total += item.payout;
            emit SettlementPaid(leaf, creatorTag, wallet, item.payout);
        }
        if (!payToken.transfer(wallet, total)) revert TransferFailed();
    }

    /// @notice Must match hashSettlementLeaf in src/shared/ledgerProof.ts.
    function settlementLeaf(bytes32 creatorTag, Settlement calldata item) public pure returns (bytes32) {
        return keccak256(
            abi.encode(
                "iruka.settlement.v2",
                item.fromSeq,
                item.toSeq,
                item.workTag,
                creatorTag,
                item.spent,
                item.paidSpent,
                item.payout
            )
        );
    }

    function claimedLeaves(bytes32[] calldata leaves) external view returns (bool[] memory result) {
        result = new bool[](leaves.length);
        for (uint256 i = 0; i < leaves.length; i++) {
            result[i] = claimed[leaves[i]];
        }
    }

    /// @notice USDT available to pay creators.
    function pool() external view returns (uint256) {
        return payToken.balanceOf(address(this));
    }

    function withdrawPool(address to, uint256 amount) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        emit PoolWithdrawn(to, amount);
        if (!payToken.transfer(to, amount)) revert TransferFailed();
    }

    function _recordPurchase(bytes32 orderId, address token, uint256 value) private {
        if (paused) revert Paused();
        if (value == 0 || orderId == bytes32(0)) revert InvalidPurchase();
        if (paidOrders[orderId]) revert OrderAlreadyPaid(orderId);
        paidOrders[orderId] = true;
        emit PearlPurchased(orderId, msg.sender, token, value);
    }

    function _pull(address to, uint256 amount) private {
        if (!payToken.transferFrom(msg.sender, to, amount)) revert TransferFailed();
    }

    /// @dev Sorted-pair Merkle tree, as in ledgerProof.ts.
    function _rootOf(bytes32 node, bytes32[] calldata proof) private pure returns (bytes32) {
        for (uint256 i = 0; i < proof.length; i++) {
            node = node < proof[i]
                ? keccak256(abi.encodePacked(node, proof[i]))
                : keccak256(abi.encodePacked(proof[i], node));
        }
        return node;
    }

    function _recover(bytes32 digest, bytes calldata signature) private pure returns (address) {
        if (signature.length != 65) return address(0);
        return ecrecover(
            digest, uint8(signature[64]), bytes32(signature[0:32]), bytes32(signature[32:64])
        );
    }

    function checkpointCount() external view returns (uint256) {
        return _checkpoints.length;
    }

    function checkpoint(uint256 index) external view returns (Checkpoint memory) {
        return _checkpoints[index];
    }

    function setKeeper(address keeper_) external onlyOwner {
        if (keeper_ == address(0)) revert ZeroAddress();
        keeper = keeper_;
        emit KeeperChanged(keeper_);
    }

    function setTreasury(address payable treasury_) external onlyOwner {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        emit TreasuryChanged(treasury_);
    }

    function setPaused(bool paused_) external onlyOwner {
        paused = paused_;
        emit PausedChanged(paused_);
    }

    function transferOwnership(address owner_) external onlyOwner {
        if (owner_ == address(0)) revert ZeroAddress();
        owner = owner_;
        emit OwnershipTransferred(owner_);
    }
}
