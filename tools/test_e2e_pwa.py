import os
from playwright.sync_api import sync_playwright

OUT = "/home/user/shots"
os.makedirs(OUT, exist_ok=True)
IOS_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
AND_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36"

def ctx(p, ua, w=390, h=844):
    b = p.chromium.launch(headless=True)
    c = b.new_context(viewport={"width": w, "height": h}, user_agent=ua,
                      is_mobile=True, has_touch=True, locale="id-ID")
    return b, c

def main():
    errors = []
    with sync_playwright() as p:
        # ============ ANGGOTA (iPhone) ============
        b, c = ctx(p, IOS_UA)
        page = c.new_page()
        page.on("pageerror", lambda e: errors.append("anggota-ios: " + str(e)))
        page.goto("http://127.0.0.1:8081/")
        page.wait_for_timeout(300)
        print("A-ios platform:", page.evaluate("document.documentElement.dataset.platform"))
        page.screenshot(path=f"{OUT}/01-anggota-login-ios.png")
        # login
        page.fill("#loginNo", "1")
        page.fill("#loginPin", "1234")
        page.click("#btnLogin")
        page.wait_for_timeout(250)
        print("A-ios after login, hero:", page.locator("#heroStatus").inner_text())
        page.screenshot(path=f"{OUT}/02-anggota-beranda-ios.png")
        # absen: Hadir + lunas
        page.click('#segStatus button[data-st="H"]')
        page.evaluate("document.getElementById('lunasSaya').click()")
        page.fill("#ketSaya", "Tepat waktu")
        page.click("#btnSimpanAbsen")
        page.wait_for_timeout(250)
        print("A-ios toast:", page.locator("#toast").inner_text())
        print("A-ios hero:", page.locator("#heroStatus").inner_text(), "|", page.locator("#iuranInfo").inner_text())
        # data diri
        page.click('.tabbar button[data-page="data"]')
        page.fill("#dNama", "NY. SITI AMINAH")
        page.fill("#dPangkat", "Bripka")
        page.fill("#dNrp", "72010101")
        page.fill("#dJabatan", "Bendahara")
        page.fill("#dHp", "08123456789")
        page.fill("#dAlamat", "Jl. Merdeka No. 5, Boltime")
        page.click("#btnSimpanData")
        page.wait_for_timeout(250)
        print("A-ios data toast:", page.locator("#toast").inner_text())
        page.screenshot(path=f"{OUT}/03-anggota-datadiri-ios.png")
        # riwayat
        page.click('.tabbar button[data-page="riwayat"]')
        page.wait_for_timeout(250)
        print("A-ios riwayat rows:", page.locator("#listRiwayat .row").count(),
              "| hadir:", page.locator("#rtHadir").inner_text())
        page.screenshot(path=f"{OUT}/04-anggota-riwayat-ios.png")
        # profil + ganti pin
        page.click('.tabbar button[data-page="profil"]')
        page.fill("#pinLama", "1234")
        page.fill("#pinBaru", "2468")
        page.click("#btnGantiPin")
        page.wait_for_timeout(200)
        print("A-ios ganti pin toast:", page.locator("#toast").inner_text())
        page.screenshot(path=f"{OUT}/05-anggota-profil-ios.png")
        # logout + login dengan pin baru
        page.click("#btnLogout")
        page.wait_for_timeout(150)
        page.click('#overlay [data-act="ok"]')
        page.wait_for_timeout(250)
        page.fill("#loginNo", "1")
        page.fill("#loginPin", "2468")
        page.click("#btnLogin")
        page.wait_for_timeout(250)
        print("A-ios relogin ok:", page.locator("#appShell").get_attribute("class"))
        b.close()

        # ============ ANGGOTA (Android) ============
        b, c = ctx(p, AND_UA, 412, 915)
        page = c.new_page()
        page.on("pageerror", lambda e: errors.append("anggota-and: " + str(e)))
        page.goto("http://127.0.0.1:8081/")
        page.wait_for_timeout(300)
        print("A-and platform:", page.evaluate("document.documentElement.dataset.platform"))
        page.fill("#loginNo", "2")
        page.fill("#loginPin", "1234")
        page.click("#btnLogin")
        page.wait_for_timeout(250)
        page.click('#segStatus button[data-st="S"]')
        page.click("#btnSimpanAbsen")
        page.wait_for_timeout(250)
        page.screenshot(path=f"{OUT}/06-anggota-beranda-android.png")
        page.click('.tabbar button[data-page="riwayat"]')
        page.wait_for_timeout(250)
        page.screenshot(path=f"{OUT}/07-anggota-riwayat-android.png")
        b.close()

        # ============ PENGELOLA (Android) ============
        b, c = ctx(p, AND_UA, 412, 915)
        page = c.new_page()
        page.on("pageerror", lambda e: errors.append("pengelola-and: " + str(e)))
        page.goto("http://127.0.0.1:8082/")
        page.wait_for_timeout(300)
        print("P-and platform:", page.evaluate("document.documentElement.dataset.platform"))
        page.screenshot(path=f"{OUT}/08-pengelola-login-android.png")
        page.fill("#loginKode", "PENGELOLA")
        page.fill("#loginPin", "1234")
        page.click("#btnLogin")
        page.wait_for_timeout(250)
        print("P-and dash hero:", page.locator("#heroHadir").inner_text())
        page.screenshot(path=f"{OUT}/09-pengelola-dashboard-android.png")
        # isi data anggota dulu
        page.click('.tabbar button[data-page="anggota"]')
        page.wait_for_timeout(200)
        page.click('#listAnggota .row[data-no="1"]')
        page.wait_for_timeout(200)
        page.fill("#mbNama", "NY. SITI AMINAH")
        page.fill("#mbJabatan", "Bendahara")
        page.click("#mbSimpan")
        page.wait_for_timeout(250)
        print("P-and simpan anggota:", page.locator("#toast").inner_text())
        # absensi detail
        page.click('.tabbar button[data-page="absensi"]')
        page.wait_for_timeout(250)
        page.click('#listAbsen .row[data-no="1"]')
        page.wait_for_timeout(200)
        page.screenshot(path=f"{OUT}/10-pengelola-detail-absen-android.png")
        page.click('#dtSeg button[data-st="H"]')
        page.evaluate("document.getElementById('dtLunas').click()")
        page.click("#dtSimpan")
        page.wait_for_timeout(250)
        print("P-and simpan absen:", page.locator("#toast").inner_text())
        # tandai semua hadir
        page.click('.tabbar button[data-page="beranda"]')
        page.wait_for_timeout(250)
        page.click("#akSemuaHadir")
        page.wait_for_timeout(150)
        page.click('#overlay [data-act="ok"]')
        page.wait_for_timeout(300)
        print("P-and stats:", page.locator("#stHadir").inner_text(), "hadir,",
              page.locator("#stBelum").inner_text(), "belum")
        page.screenshot(path=f"{OUT}/11-pengelola-dashboard2-android.png")
        # undian
        page.click('.tabbar button[data-page="undian"]')
        page.wait_for_timeout(250)
        page.click('#listUndian [data-acak="12"]')
        page.wait_for_timeout(250)
        print("P-and undian toast:", page.locator("#toast").inner_text())
        page.screenshot(path=f"{OUT}/12-pengelola-undian-android.png")
        # atur
        page.click('.tabbar button[data-page="atur"]')
        page.wait_for_timeout(250)
        page.screenshot(path=f"{OUT}/13-pengelola-atur-android.png")
        b.close()

        # ============ PENGELOLA (iPhone) ============
        b, c = ctx(p, IOS_UA)
        page = c.new_page()
        page.on("pageerror", lambda e: errors.append("pengelola-ios: " + str(e)))
        page.goto("http://127.0.0.1:8082/")
        page.wait_for_timeout(300)
        print("P-ios platform:", page.evaluate("document.documentElement.dataset.platform"))
        page.fill("#loginKode", "PENGELOLA")
        page.fill("#loginPin", "1234")
        page.click("#btnLogin")
        page.wait_for_timeout(250)
        page.screenshot(path=f"{OUT}/14-pengelola-dashboard-ios.png")
        page.click('.tabbar button[data-page="absensi"]')
        page.wait_for_timeout(250)
        page.screenshot(path=f"{OUT}/15-pengelola-absensi-ios.png")
        b.close()

    print("PAGE ERRORS:", errors)

main()
