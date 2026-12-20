# Setup guide

The Setup page on your site walks you through this. Use this guide when you want more detail.

Meta, Vercel and Supabase move their buttons around. If a name here doesn't match what you see, look for the closest one.

## 1. Put it online

1. Click **Deploy with Vercel** in the [README](../README.md) and log in with GitHub. If you land on a general "New Project" page afterwards, go back and click the button again.
2. When Vercel offers **Supabase**, click **Add**, accept the terms and choose the **Free Plan**. Leave the region on **Washington**, even if you live far away: Vercel runs your site there, and every page is faster when the database is next to it. That's your database.
3. For `APP_PASSWORD`, make up a password of at least 10 characters. Save it in your password manager.
4. Click **Deploy** and wait for it to finish.
5. Open your site. Type any email of yours and the `APP_PASSWORD` you made up, then click **Make it mine**. Only the first person to do this becomes the owner.

<details>
<summary>Already have a Supabase project, or the Supabase step didn't show up?</summary>

1. In Vercel, open your project and go to **Storage**. Connect Supabase there, then redeploy.
2. Or use your own project. Add the values from [`.env.example`](../.env.example) under **Settings → Environment Variables** and redeploy.
3. Without `POSTGRES_URL`, open the Supabase SQL editor, paste everything from [`supabase/setup.sql`](../supabase/setup.sql) and click **Run**.
</details>

## 2. Connect Instagram

Use your main address (like `your-app.vercel.app`), not the long preview address of a single deployment.

1. In the Instagram app, check that your account is **professional** (Creator or Business) and public.
2. At [developers.facebook.com/apps](https://developers.facebook.com/apps), click **Create app**. Pick the use case for managing messages and content on Instagram, and connect your business portfolio. Create one if you don't have it.
3. Open the Instagram use case and choose **API setup with Unified login**.
4. Add the permissions `instagram_basic`, `instagram_manage_comments` and `instagram_manage_messages`.
5. Create the login configuration when asked. Choose a **system-user token** that **never expires**.
6. Connect your Instagram account, click **Generate token** and copy it. Meta shows it only once.
7. Turn on **Webhook Subscription** next to your account.
8. Open **App settings → Basic** and copy the **App secret**.
9. Paste both into step 1 on your Setup page. It checks them with Meta and finds your account.

## 3. Send comments to your site

1. In your Meta app, open **Webhooks** and choose **Instagram**.
2. Paste the **Callback URL** and **Verify token** from your Setup page and click **Verify and save**.
3. Subscribe to `comments`, `messages` and `messaging_postbacks`.

Your Setup page ticks this step by itself.

## 4. Go live and try it

1. On the Setup page, fill in your name and a public email. That creates your privacy page.
2. Paste the two links it gives you into **App settings → Basic** and save.
3. Switch the app to **Live**. Until then, only people you add as testers get DMs.
4. Create an automation, then comment your keyword from **another** account. The app ignores your own comments.

**Haven't posted the reel yet?** Choose **My next reel** under “Which reel?” and go live. The first reel you post after that gets the automation. Photos and stories don't count. If two automations are waiting, the older one takes the next reel and the other takes the one after.

## 5. Add your Facebook Page (optional)

The same automations can answer comments on your Facebook Page. Finish Instagram first, then open **Account → Facebook Page** and follow the steps there.

1. In the same Meta app, open **Use cases** and add **Engage with customers on Messenger** and **Manage everything on your Page**. Meta doesn't let you remove a use case later.
2. In [Graph API Explorer](https://developers.facebook.com/tools/explorer), choose your app and **User Token**. Add `pages_show_list`, `pages_messaging`, `pages_read_engagement`, `pages_read_user_content`, `pages_manage_metadata`, `pages_manage_engagement` and `business_management`.
3. Click **Generate Access Token**, log in as yourself and **tick your Page**.
4. Paste the token. BWF-DM swaps it for a lasting one and asks Meta to send your Page's comments here.
5. Open an automation, tap **Change where**, switch on **Facebook** and save.
6. Ask a friend to comment the keyword from their own profile. **Account → Facebook Page** then says what happened to it.

What's different on Facebook: it works on Pages, not personal profiles. "Follow me" is skipped because Facebook doesn't tell apps who follows a Page. Story replies, test mode and catching up on missed comments are only on Instagram.

## 6. Turn on phone alerts (optional)

Open **Account → Phone alerts** and click **Turn on alerts**. Install the free [ntfy](https://ntfy.sh) app, subscribe to the topic it shows and send a test. BWF-DM checks itself every morning and only writes when something needs you. The alerts go through ntfy.sh and never contain names or emails.

You don't need Meta's App Review while the app only handles your own account.

## Good to know about emails and phone numbers

If you ask for an email or phone number, say what you'll use it for. Only send newsletters to people who were told about them, and delete anyone who asks: there's a **Delete** button next to each one.

## If something goes wrong

| What you see | What to do |
|---|---|
| "The database isn't ready" | In Vercel, check that Supabase is connected under **Storage**, then redeploy. |
| "Token is invalid" | Generate a new token and paste it into step 1 of Setup. No redeploy needed. |
| "App secret doesn't belong to the app" | You have more than one Meta app. Copy the secret from the one that made the token. |
| "No Page came with this token" | Make the token again and tick your Page, and your business if it asks. |
| Facebook comments do nothing | Open **Account → Facebook Page**. It says what happened to the last comment. Then check that **Facebook** is switched on in the automation and the right video is picked. |
| A reel shared to both apps shows up twice | Open **Posts** and tap **Refresh**. If it stays, the caption and the time are too different to tell. Use **Any reel**, or one automation for each. |
| Meta won't save the webhook | Copy both values again from your Setup page. Use your main address. |
| Comments do nothing | Check that the app is **Live**, your account is public and **Webhook Subscription** is on. Then click **Turn on events** in the last step of Setup. |
| The DM arrives but the button does nothing | Check that `messaging_postbacks` is subscribed in your Meta app. Some accounts also have a setting called **Allow access to messages**: search for it in Instagram's settings and turn it on. If yours doesn't have it, you don't need it. |
| Meta says the privacy URL is invalid | Vercel's bot protection sometimes blocks Meta's checker. Put a copy of the two pages somewhere else, such as a free Cloudflare Worker, and use those links. |
| A DM failed | Open **Analytics → Latest → Failed**. It shows Instagram's reason. |
| Everything stopped after a quiet week | Supabase pauses free projects that aren't used. Open your project in Supabase and click **Restore**, then use catch-up. |
| You forgot your password | In Supabase, open **Authentication → Users**, delete your user, then run `delete from app_state where key = 'owner';` in the SQL editor. Open your site and claim it again with `APP_PASSWORD`. Your automations stay. |

## Deleting someone's data

If a person asks you to delete their data, run this in the Supabase SQL editor with their Instagram username, or their name if they wrote on Facebook. Facebook often hides names: if yours has none, search for the email or number they gave under **People** and delete it there.

```sql
create temp table who as
  select ig_user_id from ig_dm_log where username = 'their_username' and ig_user_id is not null
  union select ig_user_id from answers where username = 'their_username';
delete from answers    where ig_user_id in (select ig_user_id from who);
delete from contacts   where ig_user_id in (select ig_user_id from who);
delete from email_asks where ig_user_id in (select ig_user_id from who);
delete from links      where ig_user_id in (select ig_user_id from who);
delete from ig_dm_log  where ig_user_id in (select ig_user_id from who) or username = 'their_username';
```

Activity older than 12 months is deleted automatically.

## Updating

When a new version is out, **Account** says so. Your automations, messages and lists stay. Changes you made to the code yourself are replaced, so skip this if you did.

**The first time**

1. Open **Account → Update** on your site and tap **Add the updater**. GitHub opens with a small file already filled in.
2. Click **Commit changes**, twice. That's all: it fetches the newest version, and Vercel puts it online within a few minutes.

**After that,** tap **Run the updater**, then **Run workflow** twice.

No Update section on your site? Then you have the first version. Open your copy on GitHub, click **Add file → Create new file**, name it `.github/workflows/update-bwf-dm.yml`, paste this and click **Commit changes**:

```yaml
name: Update BWF-DM
on:
  workflow_dispatch:
  push:
    paths: ['.github/workflows/update-bwf-dm.yml']
permissions:
  contents: write
jobs:
  update:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: |
          git fetch --depth 1 https://github.com/favas1177/bwf-dm main
          git rm -rq --ignore-unmatch -- . ':!.github'
          git checkout FETCH_HEAD -- . ':!.github'
          git config user.name "$GITHUB_ACTOR"
          git config user.email "$GITHUB_ACTOR_ID+$GITHUB_ACTOR@users.noreply.github.com"
          git diff --cached --quiet && echo "Already the newest version" && exit 0
          git commit -qm "Update BWF-DM" && git push
```

If the job can't save its changes, open **Settings → Actions → General** in your copy on GitHub, choose **Read and write permissions** and run it again.

Did you set up the database by hand? Then run [`supabase/setup.sql`](../supabase/setup.sql) again in the Supabase SQL editor after each update.
