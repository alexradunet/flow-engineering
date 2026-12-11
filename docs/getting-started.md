---
layout: default
title: Getting started
---

# 🧙 Getting started

Mage needs Node 22 or later, git with your `user.name` and `user.email` set, and a harness that reads Agent Skills or that can read a file. It is made for Linux and macOS, and its tests run on Linux.

## 1. Copy the folder into your repository

You can read all of it before you use it: 3 pages and one script.

```bash
git clone --depth 1 --branch v0.0.1 https://github.com/alexradunet/mage-engineering /tmp/mage-engineering
mkdir -p .agents/skills
cp -r /tmp/mage-engineering/.agents/skills/mage .agents/skills/mage
```

With Nix, the flake gives the skill folder as `packages.<system>.default`, below `share/agent-skills/mage`.

## 2. Ask your agent to set it up

Open a session of your harness in the repository, and say:

> Read `.agents/skills/mage/SKILL.md` and set up Mage.

The setup is the first task of Mage in the repository. In it, the agent:

1. tests the rights that the script needs,
2. makes what its own program needs to find the skill in later sessions,
3. adds the Mage block to `AGENTS.md`,
4. asks you where tickets and pull requests live, and writes your answers to `.mage.json`.

You read the result as a pull request.

## 3. Give the 2 rights that the script needs

The script writes to the Git directory, because it makes each commit, and it pushes one branch. A harness with a sandbox can refuse both. Give these 2 rights in the way of your harness, or run the commands of the script in a terminal yourself.

## 4. Do the first task

> Use Mage: add a file hello.txt with the word hello.

The agent reads the code, says that this task needs no design, and starts. You see the states go by: `planning`, `building`, `reviewing`, `ready`. Then:

1. Read the pull request. Its body is the summary of the agent and the result of the script.
2. Merge it on your code host.
3. Say "Mage clean" to remove the branch of the merged task.

Each task adds one file, `tasks/<task>.md`. It is merged with the change.

## What next

- [The guide](mage.html) has the commands, the task file, the capabilities, the states, the settings, and the limits.
- [The changelog](https://github.com/alexradunet/mage-engineering/blob/main/CHANGELOG.md) names each change.
