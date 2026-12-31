# Security

## Reporting a problem

Please don't open a public issue. Use **Report a vulnerability** on the repository's [Security tab](https://github.com/AloniTamar/FeaturePulse/security). If it is not available, write to the contact address in the [privacy policy](docs/PRIVACY_POLICY.md).

Say what you found, how to reproduce it, and which version or commit you used. Only test on a server you run yourself.

Fixes go into the `main` branch and the next SDK release. Older versions are not patched.

## Good to know when you run a server

- **The SDK's API key is not a secret.** Anyone can read it from an APK. It can only send events and list elements for one app, so someone could send false data with it, but not read anything. Replace it in the portal if that happens.
- **Agent tokens (`fpa_...`) are secrets.** They can read one app's removal decisions and mark a removal as done. Only a hash is stored.
- **`JWT_SECRET` protects every account.** Use a long random value and never the one from `.env.example`.
- The server does not limit login attempts yet, and anyone who reaches the portal can register. Put it behind a proxy or inside your network if that matters to you.
