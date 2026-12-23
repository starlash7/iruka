// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IrukaLedger} from "../src/IrukaLedger.sol";
import {TestUSDT} from "../src/TestUSDT.sol";
import {IrukaStoryVault, IrukaStoryVaultFactory} from "../src/IrukaStoryVault.sol";
import {LaunchValidationDataV1} from "../src/flap/FlapVaultSpec.sol";

interface Vm {
    function prank(address) external;
    function startPrank(address) external;
    function stopPrank() external;
    function deal(address, uint256) external;
    function chainId(uint256) external;
    function expectRevert() external;
    function expectRevert(bytes calldata) external;
    function envOr(string calldata, string calldata) external returns (string memory);
    function createSelectFork(string calldata) external returns (uint256);
    function skip(bool) external;
}

struct Launch {
    string name;
    string symbol;
    string meta;
    uint8 dexThresh;
    bytes32 salt;
    uint8 migratorType;
    address quoteToken;
    uint256 quoteAmt;
    bytes permitData;
    bytes32 extensionID;
    bytes extensionData;
    uint8 dexId;
    uint8 lpFeeProfile;
    uint16 buyTaxRate;
    uint16 sellTaxRate;
    uint64 taxDuration;
    uint64 antiFarmerDuration;
    uint16 mktBps;
    uint16 deflationBps;
    uint16 dividendBps;
    uint16 lpBps;
    uint256 minimumShareBalance;
    address dividendToken;
    address commissionReceiver;
    uint8 tokenVersion;
    address vaultFactory;
    bytes vaultData;
}

struct Swap {
    address inputToken;
    address outputToken;
    uint256 inputAmount;
    uint256 minOutputAmount;
    bytes permitData;
}

interface IFlap {
    function newTokenV6WithVault(Launch calldata params) external payable returns (address token);
    function swapExactInput(Swap calldata params) external payable returns (uint256);
    function taxProcessor() external view returns (address);
    function dispatch() external;
    function marketAddress() external view returns (address);
    function balanceOf(address) external view returns (uint256);
    function approve(address, uint256) external returns (bool);
}

contract Payee {
    receive() external payable {}
}

contract IrukaStoryVaultTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    address constant VAULT_PORTAL = 0x027e3704fC5C16522e9393d04C60A3ac5c0d775f;
    address constant PORTAL = 0x5bEacaF7ABCbB3aB280e80D007FD31fcE26510e9;
    address constant TOKEN_IMPL = 0xE6Ff967a887084c16D0fD71548CF709542cc1557;
    address constant GUARDIAN = 0x76Fa8C526f8Bc27ba6958B76DeEf92a0dbE46950;
    string constant STORY = "5e56ca46-38a4-4432-8169-d6a5100965d5";
    address keeper = address(0xCAFE);
    Payee treasury;
    IrukaLedger ledger;
    IrukaStoryVaultFactory factory;
    IrukaStoryVault vault;

    function setUp() public {
        vm.chainId(97);
        _deploy();
        vm.prank(VAULT_PORTAL);
        vault = IrukaStoryVault(payable(factory.newVault(address(0x7777), address(0), address(this), abi.encode(STORY))));
    }

    function _deploy() private {
        treasury = new Payee();
        ledger = new IrukaLedger(keeper, payable(address(treasury)), address(new TestUSDT()), 5000);
        factory = new IrukaStoryVaultFactory(address(ledger), 0.01 ether);
    }

    function _collect(uint256 amount) private {
        vm.deal(address(this), amount);
        (bool ok,) = address(vault).call{value: amount, gas: 30_000}("");
        require(ok, "tax must arrive cheaply");
    }

    function testTaxPaysReaderOrders() public {
        _collect(0.05 ether);
        vm.prank(keeper);
        vault.sponsor(bytes32(uint256(1)), 0.001 ether);
        vm.prank(GUARDIAN);
        vault.sponsor(bytes32(uint256(2)), 0.01 ether);
        (uint256 available, uint256 sponsored, uint256 orders) = vault.status();
        require(available == 0.039 ether && sponsored == 0.011 ether && orders == 2, "status");
        require(address(treasury).balance == 0.011 ether && ledger.paidOrders(bytes32(uint256(1))), "ledger paid");
    }

    function testOnlyKeeperOrGuardianSponsors() public {
        _collect(1 ether);
        vm.expectRevert(bytes(unicode"Only Iruka keeper or Guardian / 仅限 Iruka keeper 或 Guardian"));
        vault.sponsor(bytes32(uint256(1)), 0.001 ether);
    }

    function testLimitsEachOrder() public {
        _collect(0.005 ether);
        vm.startPrank(keeper);
        vm.expectRevert(bytes(unicode"Order value out of range / 订单金额超出范围"));
        vault.sponsor(bytes32(uint256(1)), 0.011 ether);
        vm.expectRevert(bytes(unicode"Order value out of range / 订单金额超出范围"));
        vault.sponsor(bytes32(uint256(1)), 0);
        vm.expectRevert(bytes(unicode"Not enough tax collected / 税收余额不足"));
        vault.sponsor(bytes32(uint256(1)), 0.006 ether);
        vault.sponsor(bytes32(uint256(1)), 0.001 ether);
        vm.expectRevert(abi.encodeWithSelector(IrukaLedger.OrderAlreadyPaid.selector, bytes32(uint256(1))));
        vault.sponsor(bytes32(uint256(1)), 0.001 ether);
        vm.stopPrank();
        (, uint256 sponsored, uint256 orders) = vault.status();
        require(sponsored == 0.001 ether && orders == 1, "failed orders do not count");
    }

    function testOnlyGuardianEmpties() public {
        _collect(1 ether);
        TestUSDT stray = new TestUSDT();
        stray.faucet();
        stray.transfer(address(vault), 5 ether);
        address safe = address(new Payee());
        vm.startPrank(keeper);
        vm.expectRevert(bytes(unicode"Only Guardian / 仅限 Guardian"));
        vault.emergencyWithdrawNative(safe);
        vm.expectRevert(bytes(unicode"Only Guardian / 仅限 Guardian"));
        vault.emergencyWithdrawToken(address(stray), safe);
        vm.stopPrank();
        vm.startPrank(GUARDIAN);
        vault.emergencyWithdrawNative(safe);
        vault.emergencyWithdrawToken(address(stray), safe);
        vm.stopPrank();
        require(safe.balance == 1 ether && stray.balanceOf(safe) == 5 ether, "moved");
    }

    function testFactoryChecksCallerPairAndStory() public {
        vm.expectRevert(bytes(unicode"Only VaultPortal / 仅限 VaultPortal 调用"));
        factory.newVault(address(1), address(0), address(this), abi.encode(STORY));
        vm.startPrank(VAULT_PORTAL);
        vm.expectRevert(bytes(unicode"BNB pairs only / 仅支持 BNB 交易对"));
        factory.newVault(address(1), address(2), address(this), abi.encode(STORY));
        vm.expectRevert(bytes(unicode"Use the story id from its Iruka link / 请使用 Iruka 链接中的故事编号"));
        factory.newVault(address(1), address(0), address(this), abi.encode("my story"));
        vm.stopPrank();
        LaunchValidationDataV1 memory data;
        (bool ok,) = factory.onBeforeLaunch(abi.encode(data));
        require(!ok, "a launch without a vault share is refused");
        data.vaultBps = 10_000;
        (ok,) = factory.onBeforeLaunch(abi.encode(data));
        require(ok, "accepted");
    }

    function testDescribesItselfToFlap() public view {
        require(vault.vaultQuoteToken() == address(0), "native");
        require(keccak256(bytes(vault.storyId())) == keccak256(bytes(STORY)), "story");
        require(vault.vaultUISchema().methods.length == 3 && bytes(vault.description()).length > 0, "vault schema");
        require(factory.vaultDataSchema().fields.length == 1, "factory schema");
        require(keccak256(bytes(factory.factorySpecVersion())) == keccak256("v2.3"), "spec");
    }

    /// Launches a real token through Flap's own contracts on a copy of BNB testnet, trades it, and spends the tax.
    /// Run with BNB_FORK_URL=https://bsc-testnet-rpc.publicnode.com; nothing is sent to the network.
    function testForkFlapTokenTaxReachesReaders() public {
        string memory url = vm.envOr("BNB_FORK_URL", "");
        vm.skip(bytes(url).length == 0);
        vm.createSelectFork(url);
        _deploy();
        Launch memory p;
        p.name = "Last Train Club";
        p.symbol = "LTC99";
        p.dexThresh = 1;
        p.salt = _saltFor7777();
        p.migratorType = 1;
        p.buyTaxRate = 500;
        p.sellTaxRate = 500;
        p.taxDuration = 100 * 365 days;
        p.antiFarmerDuration = 1 days;
        p.mktBps = 10_000;
        p.tokenVersion = 6;
        p.vaultFactory = address(factory);
        p.vaultData = abi.encode(STORY);
        vm.deal(address(this), 10 ether);
        address token = IFlap(VAULT_PORTAL).newTokenV6WithVault(p);
        address processor = IFlap(token).taxProcessor();
        vault = IrukaStoryVault(payable(IFlap(processor).marketAddress()));
        require(vault.taxToken() == token && address(vault.ledger()) == address(ledger), "Flap created our vault");
        IFlap(PORTAL).swapExactInput{value: 1 ether}(Swap(address(0), token, 1 ether, 0, ""));
        IFlap(token).approve(PORTAL, type(uint256).max);
        IFlap(PORTAL).swapExactInput(Swap(token, address(0), IFlap(token).balanceOf(address(this)) / 2, 0, ""));
        IFlap(processor).dispatch();
        require(address(vault).balance > 0.01 ether, "trading tax arrived");
        vm.prank(keeper);
        vault.sponsor(keccak256("reader order"), 0.01 ether);
        require(address(treasury).balance == 0.01 ether && ledger.paidOrders(keccak256("reader order")), "order paid");
    }

    receive() external payable {}

    /// Flap requires tax token addresses to end in 7777.
    function _saltFor7777() private view returns (bytes32 salt) {
        bytes32 codeHash = keccak256(
            abi.encodePacked(hex"3d602d80600a3d3981f3363d3d373d3d3d363d73", TOKEN_IMPL, hex"5af43d82803e903d91602b57fd5bf3")
        );
        for (uint256 i = uint256(keccak256(abi.encode(block.number)));; i++) {
            if (uint16(uint256(keccak256(abi.encodePacked(bytes1(0xff), PORTAL, bytes32(i), codeHash)))) == 0x7777) {
                return bytes32(i);
            }
        }
    }
}
