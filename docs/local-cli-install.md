# Local CLI Install

Use this when you want to install the local ERDaC CLI on your machine and run `erdac` inside personal projects without publishing anything to npm.

## Build And Install Globally

From the repo root:

```bash
npm install
npm run build
npm install -g ./packages/cli
```

That makes the `erdac` command available globally on your machine.

Verify it from any directory:

```bash
erdac --help
```

## Reinstall After Local Changes

If you change the CLI code, rebuild and reinstall it:

```bash
npm run build
npm install -g ./packages/cli
```

This refreshes the globally installed `erdac` command with your latest local changes.

## Remove The Global Install

If you want to remove the private local install later:

```bash
npm uninstall -g @erdac/cli
```

## Use In A Personal Project

Once installed globally, go to any project directory and run:

```bash
erdac init
erdac dev
```

This is meant for private local use from your machine. If you eventually publish the package, the global install command becomes:

```bash
npm install -g @erdac/cli
```
