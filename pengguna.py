
from abc import ABC, abstractmethod


class Pengguna(ABC):
    def __init__(self, user_id, nama):
        self._id = user_id
        self._nama = nama

    @property
    def id(self):
        return self._id

    @property
    def nama(self):
        return self._nama

    @abstractmethod
    def hak_akses(self):
        pass


class Bendahara(Pengguna):
    def hak_akses(self):
        return (
            "Mengelola ruang kas, anggota, tagihan, metode pembayaran, "
            "verifikasi pembayaran, pengeluaran, dan laporan."
        )


class Anggota(Pengguna):
    def hak_akses(self):
        return (
            "Melihat tagihan pribadi, mengajukan pembayaran, "
            "melihat riwayat pembayaran, dan seluruh pengeluaran kas."
        )
