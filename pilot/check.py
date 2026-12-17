from pathlib import Path
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROME_BIN"))
    for w in [360,768,1366]:
        page=browser.new_page(viewport={"width":w,"height":900})
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.goto(Path(__file__).with_name("index.html").as_uri())
        assert page.locator("strong").all_text_contents()[3:5]==["128,8 kg","43 kg"]
        for z,n in [("B",2),("A",2),("C",1),("*",5)]:
            page.select_option("select",z)
            assert page.locator("#queue button").count()==n
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        page.locator("#queue button").first.click()
        assert "5,2 kg" in page.inner_text("dialog p")
        page.click("dialog button")
        assert not errors,errors
        print(w,"OK")
    browser.close()
