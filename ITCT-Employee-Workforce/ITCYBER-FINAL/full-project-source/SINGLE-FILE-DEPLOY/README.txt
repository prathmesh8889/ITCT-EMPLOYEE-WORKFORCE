DEPLOY THIS FOLDER
==================

This folder contains the entire Workforce OS in ONE file.

  index.html   <- the whole application (CSS + JavaScript + logo, all inlined)
  vercel.json  <- security headers only, no rewrites

WHY THIS EXISTS
The normal build keeps files in an assets/ folder. If that folder does not
survive your upload, every stylesheet and script 404s and the app never starts.
This version has no assets/ folder, so there is nothing to lose.

HOW TO DEPLOY ON VERCEL
  1. Go to vercel.com -> Add New -> Project -> Deploy without Git
     (or open your existing project -> Deployments -> Create Deployment)
  2. Drag THIS FOLDER (SINGLE-FILE-DEPLOY) onto the upload area.
  3. Framework Preset: Other
     Build Command:    leave empty
     Output Directory: .
  4. Deploy, then hard-refresh the site with Ctrl+Shift+R.

TESTING LOCALLY
  Just double-click index.html. It opens straight from the file system,
  no web server needed, because there is nothing external to fetch.

CHANGING SUPABASE CREDENTIALS
  Open index.html in a text editor and search for SUPABASE_URL.
  Edit the values in the CONFIG block near the top of the <script> section.

REBUILDING
  This file is generated from the sources in assets/. If you edit those,
  regenerate it rather than editing this file by hand, or your changes will
  be overwritten on the next build.
