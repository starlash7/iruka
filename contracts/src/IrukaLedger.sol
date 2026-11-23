// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Iruka ledger anchor and pearl shop
/// @notice Stores Merkle roots of the off-chain pearl ledger in contiguous sequence ranges, and
/// receives pearl purchases. No user id, email or chat content is ever passed to this contract.
contract IrukaLedger {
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

    event CheckpointCommitted(uint256 indexed index, uint64 fromSeq, uint64 toSeq, bytes32 root, uint32 leafCount);
    event PearlPurchased(bytes32 indexed orderId, address indexed payer, uint256 value);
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

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    constructor(address keeper_, address payable treasury_) {
        if (keeper_ == address(0) || treasury_ == address(0)) revert ZeroAddress();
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

    /// @notice Pays for a server-issued pearl order. Funds go straight to the treasury.
    function purchase(bytes32 orderId) external payable {
        if (paused) revert Paused();
        if (msg.value == 0 || orderId == bytes32(0)) revert InvalidPurchase();
        if (paidOrders[orderId]) revert OrderAlreadyPaid(orderId);
        paidOrders[orderId] = true;
        emit PearlPurchased(orderId, msg.sender, msg.value);
        (bool ok,) = treasury.call{value: msg.value}("");
        if (!ok) revert TransferFailed();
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
