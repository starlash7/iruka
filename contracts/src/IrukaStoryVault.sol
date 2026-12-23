// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {
    FlapAddresses,
    VaultUISchema,
    VaultMethodSchema,
    VaultDataSchema,
    FieldDescriptor,
    ApproveAction,
    FactoryPolicy,
    LaunchValidationDataV1
} from "./flap/FlapVaultSpec.sol";

interface IIrukaLedger {
    function keeper() external view returns (address);
    function purchase(bytes32 orderId) external payable;
}

interface IERC20Min {
    function balanceOf(address account) external view returns (uint256);
}

/// @title Iruka story vault for Flap tax tokens
/// @notice A community launches its own token on Flap and picks one Iruka story. The BNB trading tax that
/// arrives here can only pay reader pearl orders in the public IrukaLedger. Iruka has no token of its own.
/// @dev Trust: the payments are pearl sales, so the BNB goes to Iruka's treasury. Iruka's keeper chooses which
/// orders are paid, each at most `maxPerOrder`; that they belong to readers of `storyId` is the server's promise,
/// not something this contract can check. Flap's guardian can empty the vault, as Flap's vault rules require.
contract IrukaStoryVault is FlapAddresses {
    IIrukaLedger public immutable ledger;
    address public immutable taxToken;
    uint256 public immutable maxPerOrder;
    /// @notice Id of the story on playiruka.space/works/<storyId>.
    string public storyId;
    uint256 public totalSponsored;
    uint256 public ordersSponsored;
    bool private _entered;

    event StorySponsored(bytes32 indexed orderId, uint256 value);
    event EmergencyWithdrawNative(address indexed to, uint256 amount);
    event EmergencyWithdrawToken(address indexed token, address indexed to, uint256 amount);

    // Flap's rules ask for literal messages because its site shows them to users.
    modifier onlyGuardian() {
        require(msg.sender == _getGuardian(), unicode"Only Guardian / 仅限 Guardian");
        _;
    }

    modifier nonReentrant() {
        require(!_entered, unicode"Reentrant call / 重入调用");
        _entered = true;
        _;
        _entered = false;
    }

    constructor(address ledger_, address taxToken_, uint256 maxPerOrder_, string memory storyId_) {
        ledger = IIrukaLedger(ledger_);
        taxToken = taxToken_;
        maxPerOrder = maxPerOrder_;
        storyId = storyId_;
    }

    receive() external payable {}

    /// @notice Pays one reader's pearl order with collected tax. The ledger refuses an order that is already paid.
    function sponsor(bytes32 orderId, uint256 value) external nonReentrant {
        require(
            msg.sender == ledger.keeper() || msg.sender == _getGuardian(),
            unicode"Only Iruka keeper or Guardian / 仅限 Iruka keeper 或 Guardian"
        );
        require(value > 0 && value <= maxPerOrder, unicode"Order value out of range / 订单金额超出范围");
        require(value <= address(this).balance, unicode"Not enough tax collected / 税收余额不足");
        totalSponsored += value;
        ordersSponsored++;
        ledger.purchase{value: value}(orderId);
        emit StorySponsored(orderId, value);
    }

    function emergencyWithdrawNative(address to) external onlyGuardian nonReentrant {
        require(to != address(0), unicode"Zero address / 零地址");
        uint256 bal = address(this).balance;
        if (bal > 0) {
            (bool ok,) = to.call{value: bal}("");
            require(ok, unicode"Native transfer failed / 原生币转账失败");
            emit EmergencyWithdrawNative(to, bal);
        }
    }

    function emergencyWithdrawToken(address token, address to) external onlyGuardian nonReentrant {
        require(token != address(0) && to != address(0), unicode"Zero address / 零地址");
        uint256 bal = IERC20Min(token).balanceOf(address(this));
        if (bal > 0) {
            // Some tokens return nothing, so an empty answer from a contract counts as success.
            (bool ok, bytes memory data) = token.call(abi.encodeWithSignature("transfer(address,uint256)", to, bal));
            require(ok && (data.length == 0 || abi.decode(data, (bool))), unicode"Token transfer failed / 代币转账失败");
            emit EmergencyWithdrawToken(token, to, bal);
        }
    }

    /// @notice What the vault holds, what it has paid for, and how many reader orders that was.
    function status() external view returns (uint256 available, uint256 sponsored, uint256 orders) {
        return (address(this).balance, totalSponsored, ordersSponsored);
    }

    /// @dev Zero address means native BNB.
    function vaultQuoteToken() public pure returns (address) {
        return address(0);
    }

    function vaultSpecVersion() public pure returns (string memory) {
        return "v3";
    }

    function description() public pure returns (string memory) {
        return unicode"Trading tax pays Iruka for pearls given to readers of one story. No extra vault fee. / 交易税向 Iruka 支付珍珠费用，赠予一部故事的读者。金库不另收手续费。";
    }

    function vaultUISchema() public pure returns (VaultUISchema memory schema) {
        schema.vaultType = "IrukaStoryVault";
        schema.description = description();
        schema.methods = new VaultMethodSchema[](3);
        schema.methods[0] = _method("status", unicode"Tax collected and pearls paid for so far. / 已收税收与已资助金额。", 0, 3);
        schema.methods[0].outputs[0] = FieldDescriptor("available", "uint256", "BNB waiting to sponsor readers", 18);
        schema.methods[0].outputs[1] = FieldDescriptor("sponsored", "uint256", "BNB already spent on pearls", 18);
        schema.methods[0].outputs[2] = FieldDescriptor("orders", "uint256", "Reader orders paid", 0);
        schema.methods[1] = _method("storyId", unicode"Story at playiruka.space/works/<storyId>. / 所资助的故事编号。", 0, 1);
        schema.methods[1].outputs[0] = FieldDescriptor("storyId", "string", "Iruka story id", 0);
        schema.methods[2] = _method("sponsor", unicode"Pays one reader order. Iruka keeper only. / 支付一笔读者订单，仅限 Iruka keeper。", 2, 0);
        schema.methods[2].inputs[0] = FieldDescriptor("orderId", "bytes32", "Pearl order id", 0);
        schema.methods[2].inputs[1] = FieldDescriptor("value", "uint256", "BNB to pay", 18);
        schema.methods[2].isWriteMethod = true;
    }

    function _method(string memory name, string memory text, uint256 inputs, uint256 outputs)
        private
        pure
        returns (VaultMethodSchema memory method)
    {
        method.name = name;
        method.description = text;
        method.inputs = new FieldDescriptor[](inputs);
        method.outputs = new FieldDescriptor[](outputs);
        method.approvals = new ApproveAction[](0);
    }
}

/// @title Factory that Flap's VaultPortal calls when a community launches a token for an Iruka story
contract IrukaStoryVaultFactory is FlapAddresses {
    address public immutable ledger;
    uint256 public immutable maxPerOrder;

    event StoryVaultCreated(address indexed vault, address indexed taxToken, address indexed creator, string storyId);

    constructor(address ledger_, uint256 maxPerOrder_) {
        require(ledger_ != address(0) && maxPerOrder_ > 0, unicode"Invalid setup / 参数无效");
        ledger = ledger_;
        maxPerOrder = maxPerOrder_;
    }

    /// @param vaultData abi.encode(string storyId)
    function newVault(address taxToken, address quoteToken, address creator, bytes calldata vaultData)
        external
        returns (address vault)
    {
        require(msg.sender == _getVaultPortal(), unicode"Only VaultPortal / 仅限 VaultPortal 调用");
        require(isQuoteTokenSupported(quoteToken), unicode"BNB pairs only / 仅支持 BNB 交易对");
        string memory storyId = abi.decode(vaultData, (string));
        require(_isUuid(bytes(storyId)), unicode"Use the story id from its Iruka link / 请使用 Iruka 链接中的故事编号");
        vault = address(new IrukaStoryVault(ledger, taxToken, maxPerOrder, storyId));
        emit StoryVaultCreated(vault, taxToken, creator, storyId);
    }

    function isQuoteTokenSupported(address quoteToken) public pure returns (bool) {
        return quoteToken == address(0);
    }

    function onBeforeLaunch(bytes calldata validationData) external pure returns (bool, string memory) {
        LaunchValidationDataV1 memory data = abi.decode(validationData, (LaunchValidationDataV1));
        if (data.quoteToken != address(0)) return (false, unicode"BNB pairs only / 仅支持 BNB 交易对");
        if (data.vaultBps == 0) return (false, unicode"Give the vault a share of the tax / 请为金库分配税收");
        return (true, "");
    }

    function vaultDataSchema() public pure returns (VaultDataSchema memory schema) {
        schema.description =
            unicode"Your token's trading tax pays Iruka for pearls given to readers of one story. / 代币交易税向 Iruka 支付珍珠费用，赠予一部故事的读者。";
        schema.fields = new FieldDescriptor[](1);
        schema.fields[0] = FieldDescriptor("storyId", "string", "Id at the end of playiruka.space/works/<storyId>", 0);
    }

    function tokenCreationPolicies() public pure returns (FactoryPolicy[] memory) {
        return new FactoryPolicy[](0);
    }

    function factorySpecVersion() public pure returns (string memory) {
        return "v2.3";
    }

    /// @dev Story ids are lowercase UUIDs. A typo would tie the tax to a story that does not exist.
    function _isUuid(bytes memory id) private pure returns (bool) {
        if (id.length != 36) return false;
        for (uint256 i = 0; i < 36; i++) {
            bytes1 c = id[i];
            bool dash = i == 8 || i == 13 || i == 18 || i == 23;
            if (dash ? c != "-" : !((c >= "0" && c <= "9") || (c >= "a" && c <= "f"))) return false;
        }
        return true;
    }
}
