# Changelog

## 0.2.0 — Unreleased

- **README demo.** A recorded terminal session (`docs/demo.gif`) captured against a synthetic fixture; the install commands work straight from Git until the first registry release.
- **English-first CLI.** All output and help text are in English; the Chinese README remains as `README.zh-CN.md`.
- JSON parse errors in a settings file name the file and the error in English.

## 0.1.0

- Initial release. Dry run for Claude Code permission rules: which rule matches a (possibly compound) command, from which of the settings layers, and whether the result is allow / ask / deny; `--tool` for non-Bash tools; `--list-rules`; read-only, zero dependencies.
