# 🔌 The capabilities of Flow

A capability is a set of operations with the same meaning in each repository. The place behind it can differ: the file `.flow.json` in the repository root binds a capability to a backend. This page names actions, not tools. You do an action with the tools of your session: a command line program, a connector, or a web request.

## 🧱 Rules for each operation

- **Do only what the script printed, or what the user asked.** The script prints an operation at its step, with the target from `.flow.json`.
- **Confirm the target before your first write in a session.** Say the backend and the target to the user, and wait for a yes. A tool can point to a different place than the binding, for example to the parent of a fork. The push of the script is not such a write: the script pushes only the branch of the task, and it asks nobody.
- **Use the target of the binding, not the default of a tool.** Give the target to the tool in clear form.
- **When you have no tool for a backend, say so and stop the operation.** Do not use a different place. Tell the user to do the operation by hand. The task itself goes on.
- **Read back after a write.** Read the ticket or the pull request again from the target, and tell the user what you saw. A tool can answer for a different place, or do only a part.
- **The script cannot test an operation.** So tell the user each operation that you did, and each one that you did not do.
- **Never merge a pull request.** Only the user merges.
- **Write no way that worked into a file.** The next session finds its own way.

## 🎫 Tickets

A ticket holds the ask and the state. The working notes (the plan, the findings, the result) stay in the task file on the branch.

| Operation | Meaning | When |
|---|---|---|
| `read` | Get the title, the text, and the state of one ticket | Before `start --ticket <id>`: the text of the ticket is the ask |
| `set-state` | Set the ticket to `open`, `working`, or `done`, in the words of the binding | `working`: the script prints it after `start`. `done`: the script prints it in `clean`, after the merge |
| `link` | Put the address of the pull request on the ticket | The script prints it when the task is ready |
| `create` | Make a ticket with a title and a text | Only when the user asks, for work that is not started now |
| `list` | Show the tickets of one state | Only when the user asks |

The key `states` of the binding gives the words of the backend for each state, for example `"working": "label flow:working"`. When the backend sets a state by itself (a merge that closes the ticket), do nothing more. When you cannot set a state, tell the user: a person can make the last move.

**With no binding,** the task file is the ticket. "Ask" is the ask, and "State" is the state. `create` is `start`, and `list` is `status`. There is no backlog.

## 🏠 Code host

| Operation | Meaning | When |
|---|---|---|
| `open-request` | Open a pull request from the task branch into the default branch, with the title and the body that the script printed | The script prints it when the task is ready |

**With no binding,** the script pushes the branch and prints the title and the body. The user opens the pull request.

## 🧠 Memory

| Operation | Meaning | When |
|---|---|---|
| `recall` | Read what matches the task, before the plan | The job of the plan names it |
| `record` | Record at most 1 lesson of the task: a gotcha with its cause, or a decision with its reason | The job of the work names it |

**With no binding,** the memory is the folder `wiki/`, when it has the file `index.md`. When a job names no memory, the repository has none: do nothing. A lesson is then a file change in the pull request, and the merge of the user decides if it stays. With a different backend, a lesson is not in the pull request, so show it to the user and record it only after a yes.

## 🐟 Fresh reader

| Operation | Meaning | When |
|---|---|---|
| `read` | An agent that has not seen this conversation reads a design or a change, and writes its own section of the task file | The states `designing` and `reviewing` |

Nothing binds this capability. The property is what counts: the reader starts with a new context, and it gets only the job text. The job that the script prints names the ways: a sub-agent with a new context, a new process of your own program, or a new session that the user opens. The last way needs no feature of a program, so each session has it.

## 📎 The binding in `.flow.json`

```json
{
  "tickets": { "backend": "forgejo issues", "target": "git.example.org/alex/app", "states": { "open": "open", "working": "label flow:working", "done": "closed" } },
  "host": { "backend": "forgejo", "target": "git.example.org/alex/app" },
  "memory": { "backend": "files", "target": "wiki" }
}
```

- `backend` is a name for people and agents. The script knows only `files` for the memory.
- `target` is the exact place: the host with the owner and the repository, a project, or a folder.
- Each value is one line of at most 80 characters. The command `doctor` of the script tests the file.
- The file does not say how to reach a backend. Each session works that out from its tools.
