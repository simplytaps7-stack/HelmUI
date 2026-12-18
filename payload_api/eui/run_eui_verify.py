
import json, os, traceback
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE='http://localhost:5173'
OUT=Path('payload_api/eui')
OUT.mkdir(parents=True, exist_ok=True)
results=[]
def rec(id, ok, note, shot=None):
    results.append({'id':id,'ok':bool(ok),'note':note,'shot':shot})
    print(('PASS' if ok else 'FAIL')+f' {id}: {note}'+(f' [{shot}]' if shot else ''))
    (OUT/'results_final.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
def snap(page,name,full=True):
    p=str(OUT/f'{name}.png'); page.screenshot(path=p, full_page=full); return p

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    ctx=browser.new_context(viewport={'width':1400,'height':900})
    page=ctx.new_page()
    errs=[]
    page.on('pageerror', lambda e: errs.append(str(e)))
    try:
        # P1 landing
        page.goto(BASE+'/', wait_until='networkidle', timeout=30000); page.wait_for_timeout(1000)
        body=page.content(); text=page.inner_text('body')
        has_re = ('real estate' in text.lower()) or ('/v1/re/leads' in body.lower())
        s=snap(page,'P1_01_landing_desktop')
        rec('EUI-P1-landing', ('HelmUI Education' in page.title()) and ('education workspace' in text.lower()) and not has_re and 'Sign in' in text,
            f'title={page.title()!r} visibleRealEstate={("real estate" in text.lower())} hasLeadsApiRef={("/v1/re/leads" in body.lower())}', s)
        page.get_by_role('button', name='Sign in to workspace').click(); page.wait_for_timeout(1000)
        s=snap(page,'P1_02_cta_to_login')
        rec('EUI-P1-cta', page.url.startswith(BASE+'/login'), f'url={page.url}', s)

        # P2 login pages
        page.goto(BASE+'/login', wait_until='networkidle', timeout=30000); page.wait_for_timeout(800)
        s=snap(page,'P2_01_login_generic')
        t=page.inner_text('body')
        rec('EUI-P2-login-generic', 'Continue with Google' in t and 'Teacher' in t and 'Student' in t, f'url={page.url}', s)
        page.goto(BASE+'/login/teacher', wait_until='networkidle', timeout=30000); page.wait_for_timeout(800)
        s=snap(page,'P2_02_login_teacher')
        t=page.inner_text('body')
        rec('EUI-P2-teacher', 'teacher' in t.lower() and 'Continue with Google' in t and 'use dev session' in t.lower() and 'Email address' in t and 'Password' in t, f'url={page.url}', s)
        page.goto(BASE+'/login/student', wait_until='networkidle', timeout=30000); page.wait_for_timeout(800)
        s=snap(page,'P2_03_login_student')
        t=page.inner_text('body')
        rec('EUI-P2-student', 'student' in t.lower() and 'Continue with Google' in t and 'university' in t.lower() and 'use dev session' in t.lower(), f'url={page.url}', s)

        # OAuth start redirect (real) - click Continue with Google
        oauth_req={}
        ctx.on('request', lambda req: oauth_req.setdefault('url', req.url) if '/v1/auth/google/start' in req.url else None)
        page.goto(BASE+'/login/teacher?next=%2Fteacher%2Foverview', wait_until='networkidle', timeout=30000); page.wait_for_timeout(800)
        try:
            with page.expect_navigation(wait_until='domcontentloaded', timeout=15000):
                page.get_by_role('button', name='Continue with Google').first.click()
            page.wait_for_timeout(1000)
            final=page.url
            s=snap(page,'P2_04_google_oauth_redirect')
            rec('EUI-P2-oauth-start', final.startswith('https://accounts.google.com/') and 'client_id=773936325688' in final and 'redirect_uri=' in final,
                f'oauth_request={oauth_req.get("url","")!r} final={final[:180]}', s)
        except Exception as e:
            s=snap(page,'P2_04_google_oauth_error')
            rec('EUI-P2-oauth-start', False, f'error={e} oauth_request={oauth_req.get("url","")!r}', s)
        # callback safety check (no real Google account) - invalid state should be handled
        page.goto('http://127.0.0.1:8787/v1/auth/google/callback?code=fake&state=bad', wait_until='domcontentloaded', timeout=30000)
        page.wait_for_timeout(1000)
        s=snap(page,'P2_05_oauth_callback_invalid_state')
        rec('EUI-P2-callback-safe', ('/login' in page.url and 'auth_error=' in page.url) or (page.url.startswith(BASE+'/login')),
            f'url={page.url[:220]} (expected safe redirect to login with auth_error; no crash)', s)

        # P3 role selection + fixed role
        ctx2=browser.new_context(viewport={'width':1400,'height':900})
        p2=ctx2.new_page()
        p2.goto(BASE+'/login?selectRole=1&next=%2Fteacher%2Foverview', wait_until='domcontentloaded')
        dev = p2.evaluate("""async () => { const r=await fetch('/v1/auth/dev-session',{method:'POST',headers:{'content-type':'application/json'},credentials:'include',body:JSON.stringify({email:'eui-norole@example.com',name:'EUI NoRole'})}); return {status:r.status, body:await r.json()}; }""")
        p2.goto(BASE+'/login?selectRole=1&next=%2Fteacher%2Foverview', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1000)
        s=snap(p2,'P3_01_role_select')
        t=p2.inner_text('body')
        rec('EUI-P3-select-ui', dev['status']==200 and dev['body']['user']['role'] is None and 'choose your workspace' in t.lower() and 'Confirm Teacher workspace' in t,
            f'dev={dev} url={p2.url}', s)
        p2.get_by_role('button', name='Confirm Teacher workspace').click()
        p2.wait_for_timeout(2500); p2.wait_for_load_state('networkidle')
        s=snap(p2,'P3_02_teacher_selected')
        me = p2.evaluate("""async()=>{const r=await fetch('/v1/me',{credentials:'include'}); return {status:r.status, body:await r.json()};}""")
        rec('EUI-P3-role-persisted', (p2.url.rstrip('/').endswith('/teacher') or '/teacher/overview' in p2.url) and me['status']==200 and me['body']['user']['role']=='teacher', f'url={p2.url} me.role={me["body"]["user"]["role"]}', s)
        # attempt switch via API
        locked = p2.evaluate("""async()=>{const r=await fetch('/v1/me/role',{method:'POST',headers:{'content-type':'application/json'},credentials:'include',body:JSON.stringify({role:'student'})}); return {status:r.status, body:await r.json()};}""")
        rec('EUI-P3-role-locked-api', locked['status']==409 and locked['body'].get('error',{}).get('code')=='role_locked', f'result={locked}')
        # wrong workspace redirect
        p2.goto(BASE+'/student/overview', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1500)
        s=snap(p2,'P3_03_wrong_workspace_redirect')
        rec('EUI-P3-redirect', ('/teacher' in p2.url and '/student' not in p2.url), f'url={p2.url}', s)

        # P6 session restore / no redirect loop
        p2.reload(wait_until='networkidle'); p2.wait_for_timeout(1200)
        s=snap(p2,'P6_01_session_restore')
        rec('EUI-P6-restore', ('/teacher' in p2.url and '/login' not in p2.url), f'url={p2.url}', s)
        # navigate around then reload
        p2.goto(BASE+'/teacher/files', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1000)
        p2.reload(wait_until='networkidle'); p2.wait_for_timeout(1000)
        s=snap(p2,'P6_02_restore_files')
        rec('EUI-P6-restore-deep', '/teacher/files' in p2.url, f'url={p2.url}', s)

        # P4 teacher workspace + shared modules
        checks=[]
        p2.goto(BASE+'/teacher/overview', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1000)
        s=snap(p2,'P4_01_teacher_overview')
        checks.append(('overview', '/teacher/overview' in p2.url and ('Good morning' in p2.content() or 'Overview' in p2.inner_text('body')), s))
        for sec,label,shot_name in [
            ('planning','Planning','P4_02_teacher_planning'),('classroom','Classroom','P4_03_teacher_classroom'),
            ('students','Students','P4_04_teacher_students'),('assignments','Assignments','P4_05_teacher_assignments'),
            ('assessments','Assessments','P4_06_teacher_assessments'),('resources','Resources','P4_07_teacher_resources'),
            ('messages','Messages','P4_08_teacher_messages'),('schedule','Schedule','P4_09_teacher_schedule'),
            ('insights','Insights','P4_10_teacher_insights')]:
            p2.goto(BASE+f'/teacher/{sec}', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(800)
            s=snap(p2,shot_name); t=p2.inner_text('body')
            checks.append((sec, label.lower() in t.lower() and '/teacher/'+sec in p2.url, s))
        # shared modules interactions
        p2.goto(BASE+'/teacher/chat', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1200)
        s=snap(p2,'P4_11_teacher_chat')
        checks.append(('chat', '/teacher/chat' in p2.url and ('Helm' in p2.content() or 'Ask' in p2.content() or 'New thread' in p2.content() or 'message' in p2.inner_text('body').lower()), s))
        p2.goto(BASE+'/teacher/activity', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1200)
        s=snap(p2,'P4_12_teacher_activity'); checks.append(('activity','/teacher/activity' in p2.url and 'Activity' in p2.inner_text('body'), s))
        p2.goto(BASE+'/teacher/workflows', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1200)
        s=snap(p2,'P4_13_teacher_workflows'); checks.append(('workflows','/teacher/workflows' in p2.url and ('Workflow' in p2.content() or 'Playbook' in p2.content()), s))
        p2.goto(BASE+'/teacher/apps', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1200)
        s=snap(p2,'P4_14_teacher_apps'); checks.append(('apps','/teacher/apps' in p2.url and ('Apps' in p2.content() or 'Connections' in p2.content() or 'Google' in p2.content()), s))
        p2.goto(BASE+'/teacher/computer', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1500)
        s=snap(p2,'P4_15_teacher_computer'); checks.append(('computer','/teacher/computer' in p2.url and ('Computer' in p2.content() or 'Desktop' in p2.content() or 'Browser' in p2.content()), s))
        p2.goto(BASE+'/teacher/browser', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1500)
        s=snap(p2,'P4_16_teacher_browser'); checks.append(('browser','/teacher/browser' in p2.url and ('Browser' in p2.content() or 'session' in p2.content().lower()), s))
        p2.goto(BASE+'/teacher/files', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1200)
        s=snap(p2,'P4_17_teacher_files'); checks.append(('files','/teacher/files' in p2.url and ('Files' in p2.content() or 'Upload' in p2.content() or 'documents' in p2.content().lower()), s))
        p2.goto(BASE+'/teacher/memory', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1000)
        s=snap(p2,'P4_18_teacher_memory'); checks.append(('memory','/teacher/memory' in p2.url and 'Memory' in p2.content(), s))
        p2.goto(BASE+'/teacher/overview', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1000)
        s=snap(p2,'P4_19_teacher_overview_shell'); checks.append(('overview-shell','OneSphere' in p2.content() or 'Overview' in p2.content(), s))
        failed=[c for c in checks if not c[1]]
        rec('EUI-P4-teacher-workspace', len(failed)==0, f'passed={len(checks)-len(failed)}/{len(checks)} failed={[(c[0],c[2]) for c in failed]}')

        # P5 student workspace
        ctx3=browser.new_context(viewport={'width':1400,'height':900})
        p3=ctx3.new_page()
        p3.goto(BASE+'/login/student', wait_until='domcontentloaded')
        devs = p3.evaluate("""async()=>{const r=await fetch('/v1/auth/dev-session',{method:'POST',headers:{'content-type':'application/json'},credentials:'include',body:JSON.stringify({email:'eui-student@example.com',name:'EUI Student',role:'student'})}); return {status:r.status, body:await r.json()};}""")
        p3.goto(BASE+'/student/overview', wait_until='networkidle', timeout=30000); p3.wait_for_timeout(1200)
        s=snap(p3,'P5_01_student_overview')
        t=p3.inner_text('body')
        rec('EUI-P5-student-overview', devs['body']['user']['role']=='student' and '/student/overview' in p3.url and ('ready to make today count' in t.lower() or 'study workspace' in t.lower()), f'dev={devs} url={p3.url}', s)
        checks2=[]
        for sec,label,shot_name in [
            ('assignments','Assignments','P5_02_student_assignments'),('calendar','Calendar','P5_03_student_calendar'),
            ('goals','Goals','P5_04_student_goals'),('subjects','Subjects','P5_05_student_subjects'),
            ('notes','Notes','P5_06_student_notes'),('learning','Learning','P5_07_student_learning'),
            ('messages','Messages','P5_08_student_messages'),('progress','Progress','P5_09_student_progress'),
            ('files','Files','P5_10_student_files'),('chat','Helm','P5_11_student_chat'),
            ('activity','Activity','P5_12_student_activity'),('workflows','Workflow','P5_13_student_workflows'),
            ('apps','Apps','P5_14_student_apps'),('computer','Computer','P5_15_student_computer'),
            ('browser','Browser','P5_16_student_browser'),('memory','Memory','P5_17_student_memory')]:
            p3.goto(BASE+f'/student/{sec}', wait_until='networkidle', timeout=30000); p3.wait_for_timeout(900)
            s=snap(p3,shot_name); body=p3.content(); txt=p3.inner_text('body')
            ok = (f'/student/{sec}' in p3.url) and (label.lower() in body.lower() or label.lower() in txt.lower() or sec=='chat')
            checks2.append((sec, ok, s))
        failed2=[c for c in checks2 if not c[1]]
        rec('EUI-P5-student-workspace', len(failed2)==0, f'passed={len(checks2)-len(failed2)}/{len(checks2)} failed={[(c[0],c[2]) for c in failed2]}')
        # wrong workspace redirect for student
        p3.goto(BASE+'/teacher/overview', wait_until='networkidle', timeout=30000); p3.wait_for_timeout(1200)
        s=snap(p3,'P5_18_student_wrong_workspace_redirect')
        rec('EUI-P5-redirect', '/student/' in p3.url, f'url={p3.url}', s)
        ctx3.close()

        # P6 logout
        p2.goto(BASE+'/teacher/settings', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1000)
        s=snap(p2,'P6_03_settings_before_logout')
        p2.get_by_role('button', name='Sign out').click(); p2.wait_for_timeout(2000); p2.wait_for_load_state('networkidle')
        s=snap(p2,'P6_04_after_logout')
        after_logout_url=p2.url
        # verify session cleared
        me_after = p2.evaluate("""async()=>{const r=await fetch('/v1/me',{credentials:'include'}); return {status:r.status};}""")
        p2.goto(BASE+'/teacher/overview', wait_until='networkidle', timeout=30000); p2.wait_for_timeout(1500)
        s=snap(p2,'P6_05_logged_out_guard')
        rec('EUI-P6-logout', (after_logout_url.rstrip('/')==BASE or '/login' in after_logout_url) and me_after.get('status')==401 and ('/login' in p2.url or p2.url.rstrip('/')==BASE),
            f'afterLogoutUrl={after_logout_url} meAfter={me_after} guardUrl={p2.url}', s)
        ctx2.close()

        # P7 responsive
        ctxm=browser.new_context(viewport={'width':390,'height':844})
        pm=ctxm.new_page()
        pm.goto(BASE+'/', wait_until='networkidle', timeout=30000); pm.wait_for_timeout(1000)
        s=snap(pm,'P7_01_mobile_landing')
        rec('EUI-P7-mobile-landing', 'Sign in' in pm.inner_text('body') and pm.evaluate('() => ({w:window.innerWidth,h:window.innerHeight,scrollW:document.documentElement.scrollWidth})')['scrollW'] <= 410,
            f'url={pm.url}', s)
        pm.goto(BASE+'/login/teacher', wait_until='networkidle', timeout=30000); pm.wait_for_timeout(1000)
        s=snap(pm,'P7_02_mobile_login_teacher')
        rec('EUI-P7-mobile-login-teacher', 'Continue with Google' in pm.inner_text('body'), f'url={pm.url}', s)
        pm.goto(BASE+'/login/student', wait_until='networkidle', timeout=30000); pm.wait_for_timeout(1000)
        s=snap(pm,'P7_03_mobile_login_student')
        rec('EUI-P7-mobile-login-student', 'Continue with Google' in pm.inner_text('body'), f'url={pm.url}', s)
        # mobile teacher workspace
        pm.goto(BASE+'/login/teacher', wait_until='domcontentloaded')
        devm = pm.evaluate("""async()=>{const r=await fetch('/v1/auth/dev-session',{method:'POST',headers:{'content-type':'application/json'},credentials:'include',body:JSON.stringify({email:'eui-mobile-teacher@example.com',name:'Mobile Teacher',role:'teacher'})}); return r.status;}""")
        pm.goto(BASE+'/teacher/overview', wait_until='networkidle', timeout=30000); pm.wait_for_timeout(1200)
        s=snap(pm,'P7_04_mobile_teacher_overview')
        overflow = pm.evaluate("""() => {const el=document.documentElement; return {scrollW:el.scrollWidth,clientW:el.clientWidth,overflow:el.scrollWidth-el.clientWidth};}""")
        rec('EUI-P7-mobile-teacher', '/teacher/overview' in pm.url and overflow['overflow'] <= 30, f'url={pm.url} overflow={overflow}', s)
        pm.goto(BASE+'/teacher/chat', wait_until='networkidle', timeout=30000); pm.wait_for_timeout(1000)
        s=snap(pm,'P7_05_mobile_teacher_chat')
        overflow2 = pm.evaluate("""() => {const el=document.documentElement; return {scrollW:el.scrollWidth,clientW:el.clientWidth,overflow:el.scrollWidth-el.clientWidth};}""")
        rec('EUI-P7-mobile-teacher-chat', '/teacher/chat' in pm.url and overflow2['overflow'] <= 30, f'overflow={overflow2}', s)
        ctxm.close()
        # mobile student
        ctxms=browser.new_context(viewport={'width':390,'height':844})
        pms=ctxms.new_page()
        pms.goto(BASE+'/login/student', wait_until='domcontentloaded')
        pms.evaluate("""async()=>{await fetch('/v1/auth/dev-session',{method:'POST',headers:{'content-type':'application/json'},credentials:'include',body:JSON.stringify({email:'eui-mobile-student@example.com',name:'Mobile Student',role:'student'})});}""")
        pms.goto(BASE+'/student/overview', wait_until='networkidle', timeout=30000); pms.wait_for_timeout(1200)
        s=snap(pms,'P7_06_mobile_student_overview')
        overflow3 = pms.evaluate("""() => {const el=document.documentElement; return {scrollW:el.scrollWidth,clientW:el.clientWidth,overflow:el.scrollWidth-el.clientWidth};}""")
        rec('EUI-P7-mobile-student', '/student/overview' in pms.url and overflow3['overflow'] <= 30, f'url={pms.url} overflow={overflow3}', s)
        ctxms.close()

    except Exception as e:
        traceback.print_exc()
        rec('EUI-RUNTIME-ERROR', False, str(e))
    finally:
        (OUT/'console_errors_final.json').write_text(json.dumps(errs[:300],indent=2),encoding='utf-8')
        (OUT/'results_final.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
        ctx.close(); browser.close()

passed=sum(1 for r in results if r['ok'])
failed=[r['id'] for r in results if not r['ok']]
print(f'SUMMARY passed={passed} failed={len(failed)}')
for f in failed: print('FAIL:',f)
raise SystemExit(0 if not failed else 1)
