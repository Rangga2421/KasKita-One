
class RuangKas:
    JENIS = (
        "Kelas",
        "Angkatan",
        "Organisasi",
        "UKM",
        "Kepanitiaan",
        "Komunitas",
        "Lainnya"
    )

    def __init__(self, nama, jenis, deskripsi=""):
        nama = str(nama or "").strip()

        if not nama:
            raise ValueError("Nama ruang kas wajib diisi.")

        self.nama = nama
        self.jenis = jenis if jenis in self.JENIS else "Lainnya"
        self.deskripsi = str(deskripsi or "").strip()
