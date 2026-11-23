// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IrukaLedger} from "../src/IrukaLedger.sol";

interface Vm {
    function prank(address) external;
    function deal(address, uint256) external;
    function expectRevert(bytes calldata) external;
    function expectRevert(bytes4) external;
}

contract Treasury {
    receive() external payable {}
}

contract IrukaLedgerTest {
    Vm constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    IrukaLedger ledger;
    address keeper = address(0xBEEF);
    Treasury treasury;
    address buyer = address(0xB0B);

    function setUp() public {
        treasury = new Treasury();
        ledger = new IrukaLedger(keeper, payable(address(treasury)));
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
}
