// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title SealRegistry
/// @notice Bir video kaydının saniyelik parçalarının özetlerini saklar.
///         Her mühür tek depolama yuvasıdır ve bir kez yazılınca değiştirilemez.
///         Mührün girdiği blok numarasını istemci değil kontrat yazar.
contract SealRegistry {
    /// @dev Tek slot: 160 + 32 + 32 + 32 = 256 bit.
    struct Seal {
        bytes20 chunkHash; // parçanın sha256'sının ilk 20 baytı
        uint32 length; // parçanın bayt boyu
        uint32 sealedBlock; // block.number; 0 ise yuva boş
        uint32 seenBlock; // kameranın o an gördüğü son blok, yalnızca bilgi
    }

    /// @dev Tek slot: 160 + 32 bit.
    struct Session {
        address owner;
        uint32 count; // en yüksek index + 1
    }

    /// @notice Bir oturumdaki en fazla mühür sayısı (saniyede bir mühürle 1 saat).
    uint32 public constant MAX_SEALS = 3600;

    mapping(bytes32 sessionId => Session) public sessions;
    mapping(bytes32 sessionId => mapping(uint32 index => Seal)) private _seals;

    event Sealed(bytes32 indexed sessionId, uint32 index, bytes20 chunkHash, uint32 sealedBlock);

    error NotOwner();
    error AlreadySealed();
    error IndexTooHigh();

    /// @notice Parça mührünü `index` yuvasına yazar.
    /// @dev İlk mühür oturumun sahibini belirler. Sıra şartı yoktur: düşen bir mühür
    ///      sonrakileri engellemez ve aynı index'le sonradan yazılabilir.
    ///      `seenBlock` yalnızca saklanır, işlemi asla reddettirmez.
    function seal(bytes32 sessionId, uint32 index, bytes20 chunkHash, uint32 length, uint32 seenBlock) external {
        if (index >= MAX_SEALS) revert IndexTooHigh();

        Session storage session = sessions[sessionId];
        address owner = session.owner;
        if (owner == address(0)) {
            session.owner = msg.sender;
        } else if (owner != msg.sender) {
            revert NotOwner();
        }

        Seal storage slot = _seals[sessionId][index];
        if (slot.sealedBlock != 0) revert AlreadySealed();

        uint32 sealedBlock = uint32(block.number);
        _seals[sessionId][index] =
            Seal({chunkHash: chunkHash, length: length, sealedBlock: sealedBlock, seenBlock: seenBlock});

        if (index >= session.count) session.count = index + 1;

        emit Sealed(sessionId, index, chunkHash, sealedBlock);
    }

    /// @notice 0'dan count-1'e bütün yuvalar. `sealedBlock == 0` olan yuva boştur (mühür eksik).
    function getSeals(bytes32 sessionId) external view returns (Seal[] memory out) {
        uint32 count = sessions[sessionId].count;
        out = new Seal[](count);
        for (uint32 i = 0; i < count; i++) {
            out[i] = _seals[sessionId][i];
        }
    }

    function ownerOf(bytes32 sessionId) external view returns (address) {
        return sessions[sessionId].owner;
    }
}
