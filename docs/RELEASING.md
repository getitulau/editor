# Releasing

For the [first release](#first-release), publish locally with two-factor authentication.
For each later release, open **Actions → Release → Run workflow** on `main`.

## Choosing the version

Choose **patch** for a compatible fix and **minor** for a new feature. Before `1.0.0`, also choose **minor** when
a host has to change its code. Choose **major** for the first stable release, `1.0.0`, and for breaking changes
after that. Documents saved with an earlier release must keep opening in every version.

The workflow calculates the version from the latest release tag on `main`.

## What the workflow does

The workflow runs [CI](TESTING.md#continuous-integration), checks npm and verifies that `main` still points to the
tested commit. It tags that commit as `vX.Y.Z` and publishes the library built by CI as `@itulau/editor`.
Only the release copy of the package gets the new version and becomes public. The checked-in manifest stays
private at `0.0.0`. The workflow then runs **Pages** to deploy the example from the same commit.

## When a release fails

Run **Release** again on the same commit. If the workflow created a tag, it reuses that version. If npm
already has the version, its `gitHead` must match the tested commit. A match lets the workflow skip publication
and continue to Pages. If only the site needs rebuilding, run **Pages** on its own.

If the fix needs a new commit, leave the old tag in place. The next run calculates a new version from that tag.

## First release

Create the `npm` deployment environment on GitHub and restrict it to `main`. Set the Pages source to
**GitHub Actions**. The package must exist on npm before its maintainer can configure a trusted publisher.

npm [shows the public email address](https://docs.npmjs.com/creating-a-new-npm-user-account/) of the maintainer's
account with the package. Check that address before publishing.

1. Clone `main` into a new folder once CI has passed, and build it on Node 24. Only this copy of the package gets the
   version and becomes public. Leave its changes uncommitted.

   ```bash
   git clone https://github.com/getitulau/editor.git itulau-release
   cd itulau-release
   npm ci
   npm run build
   npm pkg set version=0.1.0
   npm pkg delete private
   npm pack --dry-run
   ```

2. Check the listed files. Then sign in and publish with two-factor authentication. Publishing from the Git folder
   lets npm record the commit.

   ```bash
   npm login
   npm publish --access public
   ```

3. Run **Release** on `main` with **minor**. The workflow verifies that npm has `@itulau/editor@0.1.0`
   from that commit before it creates `v0.1.0` and deploys Pages.

Keep `main` at this commit until the workflow finishes. If `main` moved after the publish, the workflow stops.
Tag the published commit as `v0.1.0`, push the tag and run **Pages** on its own.

## Trusted publishing

When the second release is ready, configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
for GitHub Actions, repository `getitulau/editor`, workflow `release.yml` and environment `npm`. Allow direct
publishing. Run **Release** within two days of setup so npm validates the connection. GitHub needs no npm
secret. Once it works, select **Require two-factor authentication and disallow tokens** on the package's
settings page.
