
class TransaksiKas:
    @staticmethod
    def summary(rows):
        income = sum(
            float(row["amount"])
            for row in rows
            if row["kind"] == "Pemasukan"
            and row["status"] == "Terverifikasi"
        )

        expense = sum(
            float(row["amount"])
            for row in rows
            if row["kind"] == "Pengeluaran"
            and row["status"] == "Terverifikasi"
        )

        return {
            "pemasukan": income,
            "pengeluaran": expense,
            "saldo": income - expense
        }
