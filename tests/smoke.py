"""Run against an isolated, seeded demo database with no live delivery credentials."""
from playwright.sync_api import sync_playwright, expect
import datetime, os, uuid, secrets, io, zipfile

base = os.environ.get('AUTH_URL', 'http://localhost:3000')
assert os.getenv('DEMO_MODE') == 'true' and base.startswith(('http://localhost:', 'http://127.0.0.1:'))
marker = uuid.uuid4().hex[:12]
email = marker + '@example.invalid'
name = 'QA ' + marker
pw = secrets.token_hex(15)
now = datetime.datetime.now(datetime.timezone.utc)
errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH') or None, args=['--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width':390,'height':844})
    page.set_default_timeout(8500)
    page.on('pageerror', lambda e: errors.append(str(e)[:120]))

    def visit(path):
        r = page.goto(base+path,wait_until='networkidle')
        assert r.ok, (path,r.status)
        assert page.evaluate('document.documentElement.scrollWidth<=window.innerWidth'), 'Overflow '+path

    def field(k,v):
        page.locator('main [name="'+k+'"]').first.fill(v)

    def login(username,password):
        visit('/login')
        field('email',username)
        field('password',password)
        page.locator('main form .btn').first.click()
        page.wait_for_url('**/dashboard')
        page.wait_for_load_state('networkidle')

    def api(route,data=None,expected=200):
        r=page.request.fetch(base+'/api/v1/'+route,method='POST' if data is not None else 'GET',data=data,headers={'Origin':base})
        assert r.status==expected, (route,r.status,r.text()[:100])
        return r

    visit('/')
    assert page.locator('.finder select').bounding_box()['width']>100
    page.locator('.finder [name=q]').fill('Toronto')
    page.locator('.finder .btn').click()
    page.wait_for_url('**/properties?**')
    expect(page.locator('main')).to_contain_text('Toronto')
    for path in ['/sell','/calculator','/communities/toronto','/property/example-1','/login']:
        visit(path)
    print('Mobile search and responsive routes passed')
    page.set_viewport_size({'width':1400,'height':890})
    visit('/login?mode=register')
    field('email',email)
    field('name',name)
    field('password',pw)
    page.locator('main form .btn').first.click()
    page.wait_for_url('**/login?message=**')
    login(email,pw)
    api('properties',{},403)
    api('users',{},403)
    api('export',None,404)
    visit('/property/example-1')
    page.locator('main [aria-label=Favourite]').first.click()
    expect(page.locator('main [aria-label=Favourite]').first).to_have_attribute('aria-pressed','true')
    page.locator('main [aria-label=Compare]').first.click()
    expect(page.locator('main [aria-label=Compare]').first).to_have_attribute('aria-pressed','true')
    visit('/dashboard?tab=Compare')
    expect(page.locator('main table')).to_contain_text('Mississauga')
    print('Registration, credentials, access control, favourites and comparisons passed')
    visit('/buy')
    field('name',name)
    field('email',email)
    field('when',(datetime.datetime.now()+datetime.timedelta(days=2)).strftime('%Y-%m-%dT%H:%M'))
    page.locator('input[name=consent]').check()
    page.locator('main form .btn').first.click()
    expect(page.locator('main')).to_contain_text('Request received')
    visit('/dashboard?tab=Appointments')
    expect(page.locator('main')).to_contain_text('Requested Buyer')
    page.get_by_text('Sign out',exact=True).click()
    page.wait_for_url(base+'/')
    login(os.environ['OWNER_EMAIL'],os.environ['OWNER_PASSWORD'])
    visit('/dashboard?tab=Leads')
    page.get_by_text(name,exact=True).first.click()
    page.locator('select[aria-label="Change stage"]').first.select_option('Qualified')
    expect(page.locator('main select[aria-label="Change stage"]').first).to_have_value('Qualified')
    assert email in api('export').text()
    assert zipfile.ZipFile(io.BytesIO(api('export?format=xlsx').body())).testzip() is None
    print('Enquiry, appointment, administrator, CRM stage, CSV and Excel passed')
    homes=api('properties?city=Toronto').json()['rows']
    home=next(h for h in homes if h['demo'])
    original=home['status']
    home.update(authorized=True,status='Sold')
    try:
        api('properties',home)
        visit('/property/'+home['slug'])
        expect(page.locator('main')).to_contain_text('Sold')
        assert page.locator('main form').count()==0
    finally:
        home['status']=original
        api('properties',home)
    api('content',dict(title=name,kind='FAQ',published=True,body='Browser verification'))
    visit('/')
    expect(page.locator('main')).to_contain_text(name)
    api('content',dict(title=name,kind='FAQ',published=False,body='Browser verification'))
    api('subscribe',dict(email=email,consent='on'))
    api('campaign',dict(title=name,trigger='Scheduled',segment='Buyer',start=now.isoformat(),channel='Email',body='Testing with delivery disabled',delay=0))
    visit('/dashboard?tab=Campaigns')
    expect(page.locator('main')).to_contain_text(name)
    assert not errors,errors
    print('Listing status and detail, CMS publishing, subscription and campaign scheduling passed')
    browser.close()
