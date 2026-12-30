# all

Claude Code installs and enables every plugin except [Visual Docs](../visual-docs) and [Deploy to Cloudflare](../deploy-to-cloudflare) with one command.

The bundle includes [Visual Canvas](../visual-canvas) for visual plans and recaps. The `visual-plan` and `visual-recap` skills remain available separately through Visual Docs. Deploy to Cloudflare is installed on its own.

```text
/plugin install all@patrickdappollonio
```

Or from your shell:

```bash
claude plugin install all@patrickdappollonio
```

## Good to know

- **Each plugin updates on its own.** The bundle names its plugins without a version, so every plugin it installed updates to its latest version like any plugin you installed by hand.
- **New plugins come with bundle updates.** A plugin added to this marketplace is also added to this bundle, unless it is meant to be installed on its own. When the bundle gains a plugin, it gets a new version. Claude Code installs the new plugin when it updates the bundle: on auto-update, or after `claude plugin update all@patrickdappollonio` followed by `/reload-plugins`.
- **Auto-update is off by default.** Claude Code turns it on only for Anthropic's own marketplaces. To turn it on here, type `/plugin`, open the **Marketplaces** tab, select `patrickdappollonio`, and select **Enable auto-update**.
- **Uninstalling the bundle keeps the plugins.** The plugins it installed stay until you run `claude plugin uninstall all --prune`, or `claude plugin prune` after uninstalling.
- **You cannot disable one plugin while the bundle is on.** Claude Code refuses to disable a plugin that an enabled plugin depends on. To leave some out, uninstall the bundle and install the plugins you want one by one.
- **Claude Code only.** Codex has no plugin dependencies, so there is no Codex version of this bundle. In Codex, install plugins one by one. In any other agent, `npx skills add patrickdappollonio/claude-plugins --all` installs every skill.
