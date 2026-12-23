// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IrukaLedger} from "../src/IrukaLedger.sol";
import {TestUSDT} from "../src/TestUSDT.sol";

interface Vm {
    function prank(address) external;
    function deal(address, uint256) external;
    function expectRevert(bytes calldata) external;
    function expectRevert(bytes4) external;
    function sign(uint256 key, bytes32 digest) external returns (uint8 v, bytes32 r, bytes32 s);
    function addr(uint256 key) external returns (address);
    function warp(uint256) external;
}

contract Treasury {
    receive() external payable {}
}

contract IrukaLedgerTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    IrukaLedger ledger;
    TestUSDT usdt;
    uint256 constant KEEPER_KEY = 0xBEEF;
    address keeper = vm.addr(KEEPER_KEY);
    Treasury treasury;
    address buyer = address(0xB0B);

    function setUp() public {
        treasury = new Treasury();
        usdt = new TestUSDT();
        ledger = new IrukaLedger(keeper, payable(address(treasury)), address(usdt), 5000);
    }

    function testCommitsContiguousCheckpoints() public {
        vm.prank(keeper);
        ledger.commitCheckpoint(0, 10, bytes32(uint256(1)), 10);
        vm.prank(keeper);
        uint256 index = ledger.commitCheckpoint(10, 15, bytes32(uint256(2)), 5);
        require(index == 1 && ledger.checkpointCount() == 2 && ledger.lastToSeq() == 15, "state");
        IrukaLedger.Checkpoint memory c = ledger.checkpoint(1);
        require(c.fromSeq == 10 && c.toSeq == 15 && c.root == bytes32(uint256(2)), "stored");
    }

    function testRejectsGapsAndEmptyRanges() public {
        vm.prank(keeper);
        ledger.commitCheckpoint(0, 10, bytes32(uint256(1)), 10);
        vm.prank(keeper);
        vm.expectRevert(abi.encodeWithSelector(IrukaLedger.SequenceGap.selector, uint64(10), uint64(11)));
        ledger.commitCheckpoint(11, 20, bytes32(uint256(2)), 9);
        vm.prank(keeper);
        vm.expectRevert(IrukaLedger.InvalidCheckpoint.selector);
        ledger.commitCheckpoint(10, 10, bytes32(uint256(2)), 1);
    }

    function testOnlyKeeperCommits() public {
        vm.prank(buyer);
        vm.expectRevert(IrukaLedger.NotKeeper.selector);
        ledger.commitCheckpoint(0, 1, bytes32(uint256(1)), 1);
    }

    function testPurchaseForwardsFundsAndRejectsReplay() public {
        vm.deal(buyer, 1 ether);
        bytes32 order = keccak256("order-1");
        vm.prank(buyer);
        ledger.purchase{value: 0.01 ether}(order);
        require(address(treasury).balance == 0.01 ether && address(ledger).balance == 0, "forwarded");
        require(ledger.paidOrders(order), "paid");
        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(IrukaLedger.OrderAlreadyPaid.selector, order));
        ledger.purchase{value: 0.01 ether}(order);
    }

    function testPauseBlocksPurchasesAndCommits() public {
        ledger.setPaused(true);
        vm.deal(buyer, 1 ether);
        vm.prank(buyer);
        vm.expectRevert(IrukaLedger.Paused.selector);
        ledger.purchase{value: 1}(keccak256("o"));
        vm.prank(keeper);
        vm.expectRevert(IrukaLedger.Paused.selector);
        ledger.commitCheckpoint(0, 1, bytes32(uint256(1)), 1);
    }

    function testOnlyOwnerAdministers() public {
        vm.prank(buyer);
        vm.expectRevert(IrukaLedger.NotOwner.selector);
        ledger.setKeeper(buyer);
    }

    // --- USDT purchases and creator payouts ---

    bytes32 constant CREATOR = keccak256("creator");
    address wallet = address(0xCAFE);

    function buyWithUsdt(bytes32 order, uint256 amount) internal {
        vm.prank(buyer);
        usdt.faucet();
        vm.prank(buyer);
        usdt.approve(address(ledger), amount);
        vm.prank(buyer);
        ledger.purchaseWithToken(order, amount);
    }

    function item(uint256 payout) internal pure returns (IrukaLedger.Settlement memory s) {
        s = IrukaLedger.Settlement(0, 0, 10, keccak256("work"), 12, 5, payout, new bytes32[](1));
        s.proof[0] = keccak256("sibling");
    }

    function anchor(IrukaLedger.Settlement memory s) internal {
        bytes32 leaf = ledger.settlementLeaf(CREATOR, s);
        bytes32 other = s.proof[0];
        bytes32 root =
            leaf < other ? keccak256(abi.encodePacked(leaf, other)) : keccak256(abi.encodePacked(other, leaf));
        vm.prank(keeper);
        ledger.commitCheckpoint(0, 10, root, 2);
    }

    function signClaim(uint256 key, address to, uint256 deadline) internal returns (bytes memory) {
        bytes32 domain = keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256("IrukaLedger"),
                keccak256("1"),
                block.chainid,
                address(ledger)
            )
        );
        bytes32 body = keccak256(
            abi.encode(
                keccak256("Claim(bytes32 creatorTag,address wallet,uint256 deadline)"), CREATOR, to, deadline
            )
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, keccak256(abi.encodePacked("\x19\x01", domain, body)));
        return abi.encodePacked(r, s, v);
    }

    function one(IrukaLedger.Settlement memory s) internal pure returns (IrukaLedger.Settlement[] memory list) {
        list = new IrukaLedger.Settlement[](1);
        list[0] = s;
    }

    function testUsdtPurchaseKeepsTheCreatorPart() public {
        bytes32 order = keccak256("usdt-order");
        buyWithUsdt(order, 5 ether);
        require(ledger.pool() == 2.5 ether && usdt.balanceOf(address(treasury)) == 2.5 ether, "split");
        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(IrukaLedger.OrderAlreadyPaid.selector, order));
        ledger.purchaseWithToken(order, 5 ether);
    }

    function testCreatorClaimsAnAnchoredSettlementOnce() public {
        buyWithUsdt(keccak256("o"), 10 ether);
        IrukaLedger.Settlement memory s = item(2 ether);
        anchor(s);
        bytes memory signature = signClaim(KEEPER_KEY, wallet, block.timestamp + 600);
        require(ledger.claim(CREATOR, wallet, block.timestamp + 600, signature, one(s)) == 2 ether, "total");
        require(usdt.balanceOf(wallet) == 2 ether && ledger.pool() == 3 ether, "paid");
        bytes32[] memory leaves = new bytes32[](1);
        leaves[0] = ledger.settlementLeaf(CREATOR, s);
        require(ledger.claimedLeaves(leaves)[0], "marked");
        vm.expectRevert(abi.encodeWithSelector(IrukaLedger.AlreadyClaimed.selector, leaves[0]));
        ledger.claim(CREATOR, wallet, block.timestamp + 600, signature, one(s));
    }

    function testClaimRejectsChangedAmountWalletSignerAndExpiry() public {
        buyWithUsdt(keccak256("o"), 10 ether);
        IrukaLedger.Settlement memory s = item(2 ether);
        anchor(s);
        uint256 deadline = block.timestamp + 600;
        bytes memory signature = signClaim(KEEPER_KEY, wallet, deadline);
        vm.expectRevert(IrukaLedger.InvalidClaim.selector);
        ledger.claim(CREATOR, wallet, deadline, signature, one(item(3 ether)));
        vm.expectRevert(IrukaLedger.InvalidClaim.selector);
        ledger.claim(CREATOR, buyer, deadline, signature, one(s));
        vm.expectRevert(IrukaLedger.InvalidClaim.selector);
        ledger.claim(keccak256("someone else"), wallet, deadline, signature, one(s));
        bytes memory forged = signClaim(0xBAD, wallet, deadline);
        vm.expectRevert(IrukaLedger.InvalidClaim.selector);
        ledger.claim(CREATOR, wallet, deadline, forged, one(s));
        vm.expectRevert(IrukaLedger.InvalidClaim.selector);
        ledger.claim(CREATOR, wallet, deadline, "", one(s));
        vm.warp(deadline + 1);
        vm.expectRevert(IrukaLedger.InvalidClaim.selector);
        ledger.claim(CREATOR, wallet, deadline, signature, one(s));
    }

    function testDuplicateLeafInOneClaimReverts() public {
        buyWithUsdt(keccak256("o"), 10 ether);
        IrukaLedger.Settlement memory s = item(2 ether);
        anchor(s);
        bytes memory signature = signClaim(KEEPER_KEY, wallet, block.timestamp + 600);
        IrukaLedger.Settlement[] memory twice = new IrukaLedger.Settlement[](2);
        twice[0] = s;
        twice[1] = s;
        bytes32 leaf = ledger.settlementLeaf(CREATOR, s);
        vm.expectRevert(abi.encodeWithSelector(IrukaLedger.AlreadyClaimed.selector, leaf));
        ledger.claim(CREATOR, wallet, block.timestamp + 600, signature, twice);
    }

    function testOnlyOwnerWithdrawsPool() public {
        buyWithUsdt(keccak256("o"), 10 ether);
        vm.prank(buyer);
        vm.expectRevert(IrukaLedger.NotOwner.selector);
        ledger.withdrawPool(buyer, 1 ether);
        ledger.withdrawPool(wallet, 1 ether);
        require(usdt.balanceOf(wallet) == 1 ether, "withdrawn");
    }

    /// @dev Same vector as tests/onchain-ledger.test.mjs; keeps the Solidity and TypeScript leaves equal.
    function testSettlementLeafVector() public view {
        IrukaLedger.Settlement memory s =
            IrukaLedger.Settlement(0, 3, 9, bytes32(uint256(1)), 12, 5, 20000000000000000, new bytes32[](0));
        require(
            ledger.settlementLeaf(bytes32(uint256(2)), s)
                == 0xaa4e7d2e40ec09acc970315ad5012bd9054b90dfa071ed932d2374068a0be5c7,
            "vector"
        );
    }
}
