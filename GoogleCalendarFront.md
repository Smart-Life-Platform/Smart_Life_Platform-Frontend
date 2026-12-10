# Google Calendar Integration - Backend Specification

## Overview

Add optional Google Calendar integration for users registered with a Gmail account.

Goal:

- Connect Google Calendar via OAuth 2.0
- Automatically create a dedicated board called **Google Calendar**
- Synchronize Google Calendar events with tasks
- Prevent sharing this board with other users
- Keep Google Calendar columns protected from modification/deletion
- Synchronize changes in both directions

---

# User Flow

## After Registration

When a new user signs up:

```text
email ends with @gmail.com
```

Frontend displays a modal:

```text
Connect your Google Calendar?

Sync events, deadlines and reminders with your workspace.

[Connect]
[Skip]
```

If user selects:

```text
Skip
```

Nothing happens.

If user selects:

```text
Connect
```

Start Google OAuth flow.

## OAuth connection flow

The backend owns the OAuth scopes and token exchange. The frontend must not
request Google tokens itself or persist access/refresh tokens.

1. Request an authorization URL using the exact frontend callback URL:

   ```http
   GET /api/events/google-calendar/auth-url/?redirect_uri=<URL-encoded-callback>
   Authorization: Bearer <application-access-token>
   ```

   Redirect the browser to the returned `auth_url`. The backend currently
   requests these scopes:

   ```text
   https://www.googleapis.com/auth/calendar.events
   https://www.googleapis.com/auth/calendar.readonly
   https://www.googleapis.com/auth/tasks
   ```

2. Google redirects to the callback with `code` and `state`. Send both to the
   backend, together with the same callback URL:

   ```http
   POST /api/events/google-calendar/callback/
   Authorization: Bearer <application-access-token>
   Content-Type: application/json

   {
     "code": "<code-from-google>",
     "state": "<state-from-google>",
     "redirect_uri": "https://app.example/google-calendar/callback"
   }
   ```

   The backend validates the state, exchanges the code, and stores the tokens.
   Do not send tokens to the frontend or expose them in application logs.

3. Check connection state with
   `GET /api/events/google-calendar/status/`. Start synchronization with
   `POST /api/events/google-calendar/sync/` only after connection succeeds.

### Recovering from Google authorization or permission errors

An `invalid_scope` refresh error or a `403` insufficient-authentication-scopes
response means the saved Google grant cannot perform one or more requested
operations. For example, the account may have been connected before Google
Tasks access was added. Do not repeatedly retry sync with the same saved
connection.

Show a reconnect action and run the complete OAuth flow above again. The backend
authorization URL requests fresh consent (`prompt=consent`), and a successful
callback replaces the saved credentials. If Google still does not issue a
refresh token, have the user remove this app's access from their Google Account
security settings, then reconnect and accept all requested permissions.

Until reconnection succeeds, show the connection as needing attention and keep
sync disabled or report that it could not complete. Never ask the user to paste
tokens, and do not call the direct `/connect/` endpoint with stale credentials
as a workaround.

When token refresh fails with `invalid_scope` or `invalid_grant`, or Google
returns insufficient scopes for Calendar/Tasks API calls, the backend marks the
connection inactive. The sync endpoint responds with `success: false`,
`requires_reauthorization: true`, and a reconnect message. Show the reconnect
action, then after OAuth callback succeeds check status again and resume sync.
The sync does not report success while Google Tasks could not be loaded due to
missing permission.

---

# New Database Tables

## google_calendar_connections

Stores OAuth credentials.

Fields:

```text
id

user_id
    FK -> profiles.user_id

google_email

google_calendar_id

access_token

refresh_token

expires_at

is_active

last_sync_at

created_at
updated_at
```

Rules:

- One connection per user
- User may disconnect later
- Refresh token is required

---

# Google Calendar Board

After successful connection:

Create board automatically.

Board:

```text
Google Calendar
```

Properties:

```text
system_board = true

integration_type = google_calendar
```

Recommended fields to add into boards:

```sql
system_board boolean default false;

integration_type varchar(50);
```

Allowed values:

```text
google_calendar
```

---

# Protected Board

This board must be protected.

Restrictions:

```text
Cannot delete board

Cannot invite members

Cannot change ownership

Cannot duplicate board
```

Backend must reject these actions.

Only creator has access.

---

# Default Columns

Automatically create:

```text
Upcoming
Today
This Week
Completed
```

Suggested positions:

```text
1
2
3
4
```

Additional field:

```sql
is_system boolean default false;
```

for board_statuses.

For Google Calendar statuses:

```text
is_system = true
```

Backend restrictions:

```text
Cannot rename

Cannot delete

Cannot reorder
```

---

# Task Mapping

Google Calendar data is split by entity type:

```text
Google Tasks      → Tasks on the dedicated Google Calendar board
Google Calendar events → application Events
Google birthdays  → all-day application Events
```

Calendar Events use `external_event_id` for synchronization; do not treat them
as Tasks or create a second app record for an existing external ID.

## Event date and time fields

The Events API returns each Google Calendar event once, keyed by its Google
`external_event_id`; clients should key list items by the app Event `id` and
should not merge the Events response with Google Calendar board Tasks as though
they were the same record. Google Tasks are separate entities from Calendar
events.

The Events API uses `event_date` as the first calendar date and optional
`end_date` as the **inclusive last calendar date**. Omit `end_date` for a
single-day event. For example, an event running June 10 through June 12 uses:

```json
{
  "event_date": "2027-06-10",
  "end_date": "2027-06-12",
  "start_time": "09:00:00",
  "end_time": "17:00:00"
}
```

For all-day events, leave `start_time` and `end_time` null or omit them. Google
Calendar represents an all-day event's end date as exclusive; the backend
converts it to and from the inclusive `end_date` used by the app. Older events
without an `end_date` remain single-day unless sync can preserve an existing
linked Google event's end date.

Deploy the backend migration adding `events.end_date` (Django:
`python manage.py migrate`; Supabase: apply
`supabase/migrations/20261210194000_add_event_end_date.sql`) before sending
`end_date` from the frontend. Supabase must also apply
`supabase/migrations/20261210192600_allow_all_day_event_times.sql` so the time
fields accept null for all-day events.

---

# Synchronization

## Google → Application

When a Google Calendar event is created:

```text
Create application Event
```

When it is updated:

```text
Update Event by external_event_id
```

When it is deleted:

```text
Delete corresponding Event
```

---

## Application → Google

When an application Event is created:

```text
Create Google Calendar event and save external_event_id
```

When an application Event changes:

```text
Update linked Google Calendar event, including its date range
```

When an application Event is deleted:

```text
Delete linked editable Google Calendar event
```

---

# Sync Strategy

Use scheduled background job.

Recommended:

```text
Celery Beat

or

Django-Q

or

APScheduler
```

Every:

```text
5 minutes
```

Process:

```text
1. Load active connections

2. Refresh token if required

3. Pull calendar changes

4. Push task changes

5. Update sync timestamp
```

---

# Sync Ownership

Only synchronize tasks that belong to:

```text
Google Calendar board
```

Never synchronize other boards.

---

# Security Rules

Google Calendar boards:

```text
No sharing

No invitations

No board members

No owners transfer
```

Only board creator can view the board.

Even though the system supports:

```text
owner
editor
viewer
```

Google Calendar boards ignore collaboration.

---

# Backend Checks

Before any invitation:

```python
if board.system_board:
    raise PermissionDenied
```

Before deleting board:

```python
if board.system_board:
    raise PermissionDenied
```

Before modifying default statuses:

```python
if status.is_system:
    raise PermissionDenied
```

---

# Recommended New Fields

boards

```sql
system_board boolean default false;

integration_type varchar(50);
```

board_statuses

```sql
is_system boolean default false;
```

tasks

```sql
external_event_id varchar(255);
```

google_calendar_connections

```sql
new table
```

---

# Result

After connection user receives:

Google Calendar
 ├── Upcoming
 ├── Today
 ├── This Week
 └── Completed

Google Calendar Events and birthdays are stored in the application Events table;
Google Tasks remain on the dedicated Google Calendar board.