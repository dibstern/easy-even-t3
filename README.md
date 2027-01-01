# easy-even-t3 · Tailtalk for Even G2

Tailtalk is a personal T3 Code client for the Even Realities phone app and glasses. It builds on [T3 Code G2](https://github.com/xrehpicx/t3-g2) by Raj Sharma under the included MIT licence. This fork adds a personal installer, one-field pairing, HTTPS tailnet validation and T3 local speech recognition. It is independent of Even and T3.

## Thread controls in 1.1.0

- Open **Voice** on the phone. Pick a project, provider, model, effort and permissions. Tailtalk remembers these per machine and project. New projects start with approvals required. Check existing saved permissions before sending. Save a favourite to recall a combination in one tap.
- **Provider logins** shows the status and model count reported by the Mac. After signing in on the Mac, use **Refresh models** to request fresh discovery. The app checks provider health automatically while Voice is visible. If you see only one model, check which providers are installed and enabled in T3. Effort is available only for models that report choices.
- On G2 open **+ New thread**, swipe to a field, tap to open it and swipe and tap to choose. Double tap to go back. From the settings list, hold to speak. Use **Favourites** or the tap-and-hold menu for saved combinations.
- Try “New thread in Pact using Codex with high effort. Task: Summarise the latest commit.” Use names and levels available on your Mac. If a provider has several models and no clear default, say the model name. Swipe to review, tap to confirm or double tap to cancel. Omit the task to save settings, then hold again to dictate. Speech cannot directly set permissions.
- To change an idle chat, use **Voice → Existing thread** or the glasses thread menu → **Model and effort**. Choose **Apply to thread**. Switching providers can share conversation history with the new provider. Active chats, pending requests and read-only pairings cannot be edited.

## Build and promote the personal beta

From the repository on your T3 Mac, use Node 24 and your existing Even Hub login. Run `npx evenhub login` if needed.

```bash
npm run beta:release
```

This pulls fast-forward only, installs locked dependencies, checks the current Even Hub versions, builds and uploads a missing version, promotes it to beta, verifies the channel and shows tester status. It stops on errors. Rerun the same command to resume. It never publishes publicly.

If you already uploaded this version, the command uses the remote build and skips packaging and upload. It cannot verify that a manually uploaded file matches local changes or replace its description. If the version is already beta, it just confirms the channel and reports status. A newer beta blocks rollback.

**For each new build**, update the version in `app.json`, `package.json` and the lockfile together. Add a short description under that exact version in [release-notes.json](release-notes.json). Both upload paths pass that description to Even Hub. A missing, blank or over-500-character entry stops the release. The command never increments versions on retry.

The build reads the Mac’s DNS name from `tailscale status --json` and uses port 9443. Override with `T3_HOST` (MagicDNS hostname only) and `T3_PORT` if needed. Keep the package private because it contains the hostname. It contains no pairing code.

For individual steps use `npm run beta:pack`, `npm run beta:upload`, `npm run beta:promote` and `npm run beta:status`. To upload a prebuilt package, use `npm run beta:upload -- "$HOME/Downloads/Tailtalk-Studio-1.1.0.ehpk"` with a file matching the checkout version.

**Install on G2** from Me → Beta tester → Tailtalk in Even Realities. Install or update manually after each promotion. If your account is missing, run `npx evenhub testers add you@example.com --package-id com.dibstern.tailtalk` with the phone account’s email and accept the invitation. Check for Active status with `npm run beta:status`.

## Installed app and automatic startup on macOS

Use this path with a private or beta build. No preview process, Node installation for the plugin, or open Terminal window is needed for an already packaged app.

1. Sign into the [Even publisher portal](https://hub.evenrealities.com/login) using the same account as the phone. Create an app with your .ehpk file. For an existing app, open Builds and upload a new version. The equivalent CLI command for a new project after evenhub login is `evenhub create Tailtalk-Studio.ehpk --package-id com.dibstern.tailtalk --name Tailtalk --tagline "T3 Code on your glasses"`. Use the actual package filename.
2. Force-quit and reopen Even Realities. Install from Me → Apps → Private builds. Open a private build from your phone. For launch from the glasses menu, promote the build to Beta and enrol yourself as a tester.
3. On the host Mac, install the current T3 CLI, connect Tailscale and enable MagicDNS and HTTPS certificates. Set Tailscale to launch at login. Finish active work before quitting any standalone T3 server or desktop app that owns the same T3 home. Keep your macOS account logged in.
4. In the checkout run `git pull --ff-only && bash Background.command`. For a first checkout use `git clone https://github.com/dibstern/easy-even-t3.git && cd easy-even-t3 && bash Background.command`. Run as your regular user. This installs T3's per-user launchd service, checks it is running and requests persistent Tailscale Serve on 9443 with read and operate scopes. It uses T3's normal home and preserves existing network access settings. Check `t3 status` if you have previously enabled LAN or Connect.
5. Check the machine displayed in Tailtalk. Enter the Token once for a matching personalised build. Use the complete Pairing URL for a generic build or a different port. Close Terminal. Choose Machines → Test to check speech and connectivity. The phone stores its session separately from the QR preview. Expiry, revocation or clearing app data can require a new token.

After a reboot sign in to macOS once. Locking the screen is fine. Keep the computer awake. If T3 desktop offers **Turn off and open**, this disables its duplicate local environment and leaves the service running. See [T3 background service](https://github.com/pingdotgg/t3code/blob/main/docs/user/background-service.md).

- Inspect without issuing credentials with `bash Background.command status`.
- Issue a replacement with `bash Background.command pair`. For a different free port prefix the command with `T3_PORT=9444` and paste the full link.
- To undo only this setup, remove the mapping with `tailscale serve --https=9443 --set-path=/ off` if it belongs to Tailtalk. Run `t3 service uninstall` only if you no longer need the shared T3 service. Revoke the session separately in T3.

### SSH, tmux and launchd error 125

If macOS rejects both the T3 bootstrap and opening Terminal.app, stay in the original shell and run:

```bash
git pull --ff-only
bash Background.command headless
```

Use the Token printed there in the installed Tailtalk app. This mode never opens a GUI and does not require sudo. It first tries to pair with an active server. Only an explicit no-running-server response permits starting a new one. Other failures such as a Tailscale port conflict are surfaced directly.

When possible it loads a copy of T3's existing login agent in the launchd user domain with the Background session type. The original login file stays untouched. If that cannot be loaded and no service is registered, it tries a detached T3 process on 127.0.0.1 port 3773. The process log stays in the user's Library/Application Support/Tailtalk directory. Do not share logs or tokens publicly.

This recovery is for the current session. A detached process is unsupervised. Neither temporary route installs a system boot daemon. After restarting, sign in to the Mac desktop to load the original T3 login agent if present. Check `bash Background.command status`. If the original agent is absent or fails, run `bash Background.command` in that desktop login. A later SSH-only session may require running headless again. If the plugin already has a valid session, ignore any new pairing code.

### Recovering after a macOS service startup failure

If T3 Beta reports BootServiceCommandError with exit 125 at the service start step, keep the checkout. From the Mac Studio run `git pull --ff-only && bash Background.command status`. The status check prints the launchd session, checks the T3 plist and shows Tailscale routes without minting credentials.

- With no desktop domain, sign in to the Mac desktop as the intended user, locally or with Screen Sharing. SSH by itself does not create this login.
- If you are in tmux or SSH and have access to the signed-in desktop, use `bash Background.command desktop`. It opens the installer in Terminal on the Mac display, where the token will appear. Alternatively run `bash Background.command` from a regular Terminal window in the checkout. Use the latter for non-default ports or custom environment settings.
- The installer can reuse T3's existing LaunchAgent after a failed bootstrap. It avoids unloading a running job. If bootstrap fails again, the native error and status output should help identify the cause. Do not share pairing links, codes or full launchctl dumps.
- For immediate access while a desktop or foreground T3 server is already running, use `bash Background.command pair`. This does not install the login service. Keep that server running until background setup succeeds.

Run `bash scripts/background.test.sh` to exercise the installer using simulated macOS commands.

## Optional development preview on your Mac

1. Use Node 24 with npm, the current T3 CLI and a running T3 Code host. Check `node -v`, `t3 --version` and `tailscale status` in Terminal. Sign in to the same tailnet on your iPhone and Mac. Enable MagicDNS and HTTPS certificates in Tailscale. Keep the Mac awake. Choose and download a local speech model in T3 and test dictation there.
2. Pair the G2 to your iPhone. Sign in at [Even Hub](https://hub.evenrealities.com/login) using the same account, force-quit and reopen the Even app. Use version 2.2.10 or later.
3. On the Mac running T3, open Terminal or connect over SSH. Run these commands once.

   ```bash
   git clone https://github.com/dibstern/easy-even-t3.git
   cd easy-even-t3
   bash Setup.command
   ```

   This installs the locked dependencies on first run, runs T3 pairing with read and operate permissions, creates Tailtalk-Personal.ehpk and opens a temporary HTTPS preview on your tailnet. By default T3 uses port 443 and the preview uses 8443. To change them, run e.g. `T3_PORT=9443 QR_PORT=8444 bash Setup.command`. If your Tailscale CLI is elsewhere, set TAILSCALE_BIN and make sure T3 can find it on PATH.
4. When Serve is ready, open Even Hub → developer tools → Scan QR on the phone. The launcher prints the preview URL and copies it to the Mac clipboard. Paste it into Dev Preview → Link if available, or scan the QR in Terminal. Even documents [manual Link issues](https://hub.evenrealities.com/docs/get-started/quickstart/hardware) on some app versions. Check the machine name, enter only the private pairing code and tap Connect. Grant network and G2 microphone access when prompted. Use Machines → Test to check the connection and speech model.
5. Keep Terminal open while using QR preview. Ctrl-C stops the preview. T3's own HTTPS mapping persists. Re-run the command to reopen preview. If already connected, ignore the fresh token and let it expire. For package generation alone, run `bash Setup.command --pack-only`.

### Clipboard shortcuts

In the running Terminal, type a letter and press Return.

| Key | Copies |
| --- | --- |
| U | The Even Hub preview URL, without credentials |
| C | The private one-time T3 code |
| P | The full private T3 pairing URL for the Machines field |

Over SSH the clipboard belongs to the host Mac. Select the printed preview URL in your SSH client to copy it locally. On the phone, Machines → Even Hub preview → Copy URL copies the same clean address during HTTPS preview. If the WebView blocks clipboard access, long-press the displayed address. Opening it in Safari alone does not connect the G2.

For updates stop the preview, then run `git pull --ff-only && npm ci && bash Setup.command` in the checkout.

The QR contains the preview address. The personal package contains the T3 HTTPS origin. Neither contains the one-time token. The app saves the session on the phone. Keep the terminal output, pairing link, and personal package private.

## Use the glasses

- Pin a thread in T3 or tap a chat in the phone's Threads tab. Swipe on the glasses to browse and tap to open. Read streaming replies and answer requests in the thread.
- Hold the touchpad to speak and release. The countdown lets you cancel from the menu or swipe to send immediately. Tap then hold for the menu and choose Record hands-free to keep recording. Tap to send. The recording limit is one minute.
- Use Voice on your phone to set the cancellation delay, reply instructions and new-thread defaults. Choose + New thread on the glasses to dictate a new task. Select the intended project and check the agent permission mode in advance.
- A dictated message can steer a running agent. Ordinary dictation sends after the cancellation delay. Only explicit new-thread setup commands have a review step. Start with a harmless query. Use Try the demo for navigation without a server.

## Other ways to pair

The generic Tailtalk.ehpk has no host embedded. On your running T3 machine run:

    t3 pair --tailscale --scope orchestration:read --scope orchestration:operate

Paste the single complete Pairing URL into Machines and confirm the destination. The same field also accepts T3 app links. With a personal build for this machine, the Token alone works. A bare token cannot identify an unknown server. To add another host, use its full link. T3 Connect approval codes are different.

For an installed build use the Even Hub portal's private testing workflow under your own developer account. The sample package ID com.dibstern.tailtalk may need to be changed in app.json to match your account namespace before packing. No release was uploaded. QR preview is the quickest route.

## Troubleshooting

- If the code expired, run the pairing command again and use the new Token for the same host and port. If the hostname or port changed, regenerate the personal package. Avoid scanning the QR produced by a standalone T3 command in Even Hub.
- If preview fails, confirm that Tailscale Serve is enabled, the preview port is available and your tailnet rules allow both ports. Try opening the preview address in Safari to check reachability. Pair in Even Hub so you have the glasses bridge.
- If Machines → Test reports a missing model, install one on the T3 host. A recent host with native local voice and PCM16 upload support is required. Speech errors stop dispatch. There is no cloud speech fallback.
- Swipe left on a machine to forget it locally. Revoke access in T3 Settings → Sharing & access. To remove the default T3 mapping created by this setup, use `tailscale serve --https=443 --set-path=/ off` only if that mapping is no longer needed. Adjust the port for a custom mapping.

## Development

Node 24. Run `npm ci`, `npm test` and `npm run pack`. The latter runs TypeScript, Vite, a network whitelist check and the Even Hub packer. Setup.command builds the current checkout each time. The browser demo is available at /#demo with npm run dev. No Mac helper is needed at runtime for an installed package.

Verified with 217 Vitest tests and two clipboard tests, package generation, a simulated CLI and a mobile Chromium pairing smoke test using mocked HTTP responses. Live T3, Tailscale, iOS and G2 hardware still need an on-device test.

References: [T3 remote access](https://github.com/pingdotgg/t3code/blob/main/docs/user/remote-access.md), [Even hardware setup](https://hub.evenrealities.com/docs/get-started/quickstart/hardware), [t3-even](https://github.com/Nsttt/t3-even), [t3-glasses](https://github.com/gerdums/t3-glasses).
