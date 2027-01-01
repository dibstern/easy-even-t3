# Tailtalk data flow

The Mac launcher calls T3 and Tailscale and uses npm and the Even Hub CLI for dependencies and packaging. T3 enables persistent Tailscale Serve HTTPS access. The optional preview serves static app files through a separate foreground Tailscale Serve process. Limit access with tailnet rules. Anyone able to load that preview can see the configured machine name.

The phone exchanges a one-time credential directly with the selected T3 server. It stores the issued bearer session and preferences in Even bridge storage and WebView local storage. Treat access to the phone as access to the agent. Forgetting a machine clears its local pairing record. Revoke server sessions in T3 too.

The app reads T3 messages and status and can operate agents, respond to approvals and change tasks under the permissions you grant. The default launcher requests orchestration read and operate. Extra features such as detailed spend or reset credits may be unavailable with those permissions.

Hold-to-talk and hands-free capture use the G2 microphone. When sent, audio travels to the paired machine's local speech endpoint. Tailtalk sends the transcript and instructions to T3 for regular messages and the transcript for spoken answers. The configured agent provider may receive chat content and T3 may retain it. Tailtalk does not use an external speech service or analytics. The Even app, T3, model providers and Tailscale have their own data handling practices.

Saved project choices and favourites include machine, project, provider, model, effort and permission settings. The personal package embeds the machine hostname. Share it only with intended testers. Explicit setup commands are parsed in the app after the Mac transcribes the audio. When you confirm a task, only the task and configured instructions go to the agent. Switching providers on an existing thread may expose its history to the new provider.
