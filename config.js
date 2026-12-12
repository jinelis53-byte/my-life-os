/* Edit these three values (see README, step 3). The anon key is meant to be public:
   your data is protected by login + row-level security, not by hiding this key. */
window.MLOS_CONFIG = {
  SUPABASE_URL: 'https://vcafcqooxekhhewdqcne.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZjYWZjcW9veGVraGhld2RxY25lIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcxMDIxNzUsImV4cCI6MjExMjY3ODE3NX0.aLJvOesf7ipOa6JWG8DDGZX7aySfgCBOVXk95RC0j_Y',
  VAPID_PUBLIC_KEY: '',   // optional: fill in to enable push reminders when the app is closed (README, step 11)
  ASSISTANT: false        // the assistant needs the /api folder, which this phone version leaves out
};
