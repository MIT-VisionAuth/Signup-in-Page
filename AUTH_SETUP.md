# Supabase Auth setup (one time)

## 1. Block new accounts through Google, and non-college emails
SQL Editor:

```sql
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb language plpgsql as $$
begin
  if event->'user'->'app_metadata'->>'provider' = 'google' then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'No account found. Please sign up first.'));
  end if;
  if coalesce(lower(event->'user'->>'email'), '') not like '%@mitaoe.ac.in' then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'Use your college email.'));
  end if;
  return '{}'::jsonb;
end;
$$;

grant execute on function public.hook_before_user_created to supabase_auth_admin;
revoke execute on function public.hook_before_user_created from authenticated, anon, public;
```

Then Authentication > Hooks > Before User Created > Postgres function > `hook_before_user_created`, and enable it.
**Do this before turning on Google**, or Google will create accounts.

## 2. Providers
- Email: enabled, "Confirm email" OFF, so sign-up goes straight to the portal.
- Google: create a Web OAuth client in Google Cloud Console, add the callback URL shown on
  Supabase's Google provider page, then paste the client ID and secret into Supabase (never into config.json).

## 3. Authentication > URL Configuration
Set Site URL to the sign-in page and add its full `index.html` address to Redirect URLs, for example
`https://<user>.github.io/Signup-in-Page/index.html` and
`http://localhost:5500/Signup-in-Page/index.html` (local server started in the MIT-VisionAuth folder).

## 4. Email sending
Supabase's built-in mailer is only for testing (very limited, team addresses only).
Set up custom SMTP before students sign up.

## 5. Email verification
SQL Editor (safe to run even if you ran the earlier version):

```sql
create table if not exists public.email_verifications (
  email text primary key,
  verified_at timestamptz not null default now()
);
alter table public.email_verifications enable row level security;

create or replace function public.mark_email_verified()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) m
    where m->>'method' in ('otp', 'magiclink')
  ) then
    raise exception 'Open the link from your email';
  end if;
  insert into public.email_verifications (email) values (auth.jwt()->>'email')
  on conflict (email) do nothing;
end;
$$;

-- Google sign-in already proves the mailbox
create or replace function public.is_email_verified()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.email_verifications where email = auth.jwt()->>'email')
    or exists (select 1 from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) m
               where m->>'method' = 'oauth');
$$;

revoke execute on function public.mark_email_verified, public.is_email_verified from public, anon;
grant execute on function public.mark_email_verified, public.is_email_verified to authenticated;
```

Authentication > URL Configuration > Redirect URLs: add the full address of `verify.html`, e.g.
`http://localhost:5500/Registration-Portal/verify.html`.

Authentication > Emails > **Magic Link** template:
- Subject: `Verify your MIT-VisionAuth email`
- Body:

```html
<p>Verify your email only if you just signed up for MIT-VisionAuth.</p>
<p><a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=email">Verify my email</a></p>
```
