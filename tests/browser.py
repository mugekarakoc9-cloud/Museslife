import asyncio, os, subprocess
from playwright.async_api import async_playwright
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
  c=await b.new_context(permissions=['microphone'],viewport={'width':390,'height':844})
  page=await c.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  await page.goto('http://localhost:5199/');await page.locator('h1').wait_for()
  async def go(x):
   await page.evaluate('(x)=>location.hash=x',x);await page.wait_for_timeout(100)
  async def new(kind,title,fields={}):
   await page.locator('main [data-act=new][data-type='+kind+']').first.click();await page.locator('[name=title]').fill(title)
   for key,val in fields.items():
    el=page.locator('#editor [name='+key+']')
    await el.evaluate("e=>{for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true}")
    if await el.evaluate('e=>e.tagName')=='SELECT':await el.select_option(label=val)
    else:await el.fill(val)
   await page.locator('#editor button[type=submit]').click();await page.locator('dialog').wait_for(state='hidden')
  await go('agenda');await page.get_by_role('button',name='Yıl',exact=True).click();assert await page.locator('.year-grid button').count()==12
  await page.locator('.year-grid button').first.click();assert await page.locator('.month-grid button').count()==31
  await page.locator('.month-grid button').first.click();await page.get_by_role('button',name='Bugüne dön').click()
  await go('goals');await new('goal','Haftalık hedef',{'target':'4'})
  await go('habits');await new('habit','Su',{'quantity':'2','unit':'bardak','goal':'Haftalık hedef'})
  await page.locator('[data-act=plus-habit]').click();await page.get_by_text('1 / 2 bardak').wait_for();await page.locator('[data-act=plus-habit]').click();await page.get_by_text('2 / 2 bardak').wait_for()
  await go('goals');await page.get_by_text('2 / 4 adım').wait_for()
  await go('cards');await new('card','book',{'body':'kitap'});await new('card','table',{'body':'masa'})
  await page.locator('[data-ui-deck]').select_option('Genel');assert await page.locator('.ml-card-more').count()==2
  await page.locator('.ml-card-more summary').first.click();assert await page.locator('.ml-card-more').first.evaluate('e=>e.open')
  await page.locator('[data-ui-deck]').select_option('');assert await page.locator('.ml-card-more').first.evaluate('e=>e.open')
  await page.get_by_text('Eşleştirme',exact=True).click()
  await page.locator('[data-side=front]').first.wait_for();assert await page.locator('[data-side=front]').count()==2
  for el in await page.locator('[data-side=front]').all():
   i=await el.get_attribute('data-match');await el.click();await page.locator('[data-side=back][data-match="'+i+'"]').click()
  await page.get_by_text('Eşleştirme tamamlandı',exact=True).wait_for();await page.locator('.dialog-head [data-act=close]').click()
  await page.get_by_text('Telaffuz',exact=True).click();await page.locator('[data-act=record]').click()
  await page.get_by_text('Kaydı bitir',exact=True).wait_for();await page.wait_for_timeout(450);await page.get_by_text('Kaydı bitir',exact=True).click();await page.locator('#heard audio').wait_for()
  await page.locator('.dialog-head [data-act=close]').click()
  await go('fitness');await page.locator('[data-act=program]').click();await page.get_by_text('90 günlük takvimi oluştur').click();await page.locator('.program button').first.wait_for();assert await page.locator('.program button').count()==90
  await page.locator('.program button').first.click();await page.get_by_text('Ajandada aç',exact=True).click();await page.locator('.planitem',has_text='P90X 1. gün').wait_for()
  await c.set_offline(True);await page.reload();await page.locator('.planitem',has_text='P90X 1. gün').wait_for()
  print('Habit quantities + goal, match scores, microphone permissions + audio recording/playback element, 90-day schedule + offline resume passed. Errors:',errors);assert not errors
  await b.close()
if __name__=='__main__':
 server=subprocess.Popen(['node','tests/browser-server.mjs'])
 try:
  asyncio.run(main())
 finally:
  server.terminate()
  server.wait()

