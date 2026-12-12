/* Edit these three values (see README, step 3). The anon key is meant to be public:
   your data is protected by login + row-level security, not by hiding this key. */
window.MLOS_CONFIG = {
  SUPABASE_URL: 'https://YOUR-PROJECT-ID.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR-ANON-PUBLIC-KEY',
  VAPID_PUBLIC_KEY: '',   // optional: fill in to enable push reminders when the app is closed (README, step 11)
  ASSISTANT: true         // set to false if you don't deploy /api/assistant
};
