// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {SealRegistry} from "../src/SealRegistry.sol";

contract SealRegistryTest is Test {
    SealRegistry registry;
    bytes32 constant SESSION = keccak256("oturum-1");
    address camera = address(0xCA11);
    address stranger = address(0xBAD);

    function setUp() public {
        registry = new SealRegistry();
        vm.roll(1000);
    }

    function _seal(uint32 index) internal {
        vm.prank(camera);
        registry.seal(SESSION, index, bytes20(keccak256(abi.encode(index))), 1000 + index, 999);
    }

    function test_FirstSealOpensSession() public {
        _seal(0);
        assertEq(registry.ownerOf(SESSION), camera);

        SealRegistry.Seal[] memory seals = registry.getSeals(SESSION);
        assertEq(seals.length, 1);
        assertEq(seals[0].chunkHash, bytes20(keccak256(abi.encode(uint32(0)))));
        assertEq(seals[0].length, 1000);
        assertEq(seals[0].sealedBlock, 1000);
        assertEq(seals[0].seenBlock, 999);
    }

    function test_ContractWritesBlockNumber() public {
        _seal(0);
        vm.roll(1003);
        _seal(1);
        SealRegistry.Seal[] memory seals = registry.getSeals(SESSION);
        assertEq(seals[0].sealedBlock, 1000);
        assertEq(seals[1].sealedBlock, 1003);
    }

    function test_StrangerCannotSealIntoSession() public {
        _seal(0);
        vm.prank(stranger);
        vm.expectRevert(SealRegistry.NotOwner.selector);
        registry.seal(SESSION, 1, bytes20(uint160(1)), 10, 0);
    }

    function test_FilledSlotCannotBeRewritten() public {
        _seal(0);
        vm.prank(camera);
        vm.expectRevert(SealRegistry.AlreadySealed.selector);
        registry.seal(SESSION, 0, bytes20(uint160(2)), 10, 0);
    }

    function test_SkippedIndexCanBeSealedLater() public {
        _seal(0);
        _seal(2); // 1 düştü, 2 yine de yazılır

        SealRegistry.Seal[] memory seals = registry.getSeals(SESSION);
        assertEq(seals.length, 3);
        assertEq(seals[1].sealedBlock, 0, "bos yuva");

        vm.roll(1010);
        _seal(1); // geç mühür
        seals = registry.getSeals(SESSION);
        assertEq(seals.length, 3);
        assertEq(seals[1].sealedBlock, 1010);
    }

    function test_IndexLimit() public {
        vm.prank(camera);
        vm.expectRevert(SealRegistry.IndexTooHigh.selector);
        registry.seal(SESSION, 3600, bytes20(uint160(1)), 10, 0);
    }

    function test_SealedEvent() public {
        vm.expectEmit(true, false, false, true);
        emit SealRegistry.Sealed(SESSION, 0, bytes20(keccak256(abi.encode(uint32(0)))), 1000);
        _seal(0);
    }

    function test_TagFindsSessionByFingerprint() public {
        bytes20 fp = bytes20(keccak256("ilk 1024 bayt"));
        vm.prank(camera);
        registry.tag(SESSION, fp);
        assertEq(registry.sessionOf(fp), SESSION);
        assertEq(registry.ownerOf(SESSION), camera);
        _seal(0); // etiketten sonra aynı sahip mühürleyebilir
    }

    function test_FingerprintCannotBeRetagged() public {
        bytes20 fp = bytes20(keccak256("ilk 1024 bayt"));
        vm.prank(camera);
        registry.tag(SESSION, fp);
        vm.prank(stranger);
        vm.expectRevert(SealRegistry.FingerprintTaken.selector);
        registry.tag(keccak256("baska oturum"), fp);
    }

    function test_StrangerCannotTagSession() public {
        _seal(0);
        vm.prank(stranger);
        vm.expectRevert(SealRegistry.NotOwner.selector);
        registry.tag(SESSION, bytes20(uint160(7)));
    }

    /// Gas ölçümü: `forge test --gas-report` ilk mühür ile sonraki mührü ayrı gösterir.
    function test_Gas_FirstThenNext() public {
        _seal(0);
        _seal(1);
        _seal(2);
    }
}
