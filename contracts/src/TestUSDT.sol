// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Worthless test dollar for BNB Smart Chain testnet
/// @notice Anyone can mint it, so testers can pay in "USDT". Never deploy or accept it on a main network.
contract TestUSDT {
    string public constant name = "Iruka Test USDT";
    string public constant symbol = "tUSDT";
    uint8 public constant decimals = 18;
    uint256 public totalSupply;
    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;

    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);

    /// @notice Gives the caller 100 test dollars.
    function faucet() external {
        totalSupply += 100 ether;
        balanceOf[msg.sender] += 100 ether;
        emit Transfer(address(0), msg.sender, 100 ether);
    }

    function approve(address spender, uint256 value) external returns (bool) {
        allowance[msg.sender][spender] = value;
        emit Approval(msg.sender, spender, value);
        return true;
    }

    function transfer(address to, uint256 value) external returns (bool) {
        return _move(msg.sender, to, value);
    }

    function transferFrom(address from, address to, uint256 value) external returns (bool) {
        allowance[from][msg.sender] -= value;
        return _move(from, to, value);
    }

    function _move(address from, address to, uint256 value) private returns (bool) {
        balanceOf[from] -= value;
        balanceOf[to] += value;
        emit Transfer(from, to, value);
        return true;
    }
}
