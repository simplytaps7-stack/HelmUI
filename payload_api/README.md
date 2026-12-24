# payload_api

Stepwise API payload/smoke scripts for sign-off verification.

## Rule
- Each step gets its own folder: `step0/`, `step1/`, ... `step12/`.
- Add/update Python scripts when APIs for that step are implemented.
- Run the step script after implementation/testing and record evidence in `test.md`, `book-apr.md`, `appprove.md`.
- `working_api.md` shows implemented/working/verified APIs; a step is signed off only after your explicit physical sign-off and script/evidence pass.

## Run
```powershell
python payload_api/step0/test_step0.py --base-url http://localhost:8787
python payload_api/step1/test_step1.py --base-url http://localhost:8787
```

## Current status
- Step 0: script present
- Step 1: script present
- Step 2-12: placeholders until implemented
- volunteer: `DATABASE_URL=<db of the API> python payload_api/volunteer/test_volunteer.py --base-url=http://localhost:8787 --admin-key=<VOL_ADMIN_KEY>`
