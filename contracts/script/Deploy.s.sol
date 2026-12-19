// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script, console} from "forge-std/Script.sol";
import {SealRegistry} from "../src/SealRegistry.sol";

/// forge script script/Deploy.s.sol --rpc-url monad_testnet --broadcast --private-key $DEPLOY_KEY
contract Deploy is Script {
    function run() external {
        vm.startBroadcast();
        SealRegistry registry = new SealRegistry();
        vm.stopBroadcast();
        console.log("SealRegistry:", address(registry));
    }
}
