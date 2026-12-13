# Le Bon Mot, after hours

Watch the [lights-on software factory](https://github.com/russmiles/lights-on-software-factory)
work, drawn as Le Bon Mot at night.

![The café mid-run: workers at the back tables, the pass sending a step back, a lamp at the held table](docs/mid-run.jpg)

## Why a café, and not a factory floor

The lights-on factory is called a factory, but what runs through it is not
an assembly line. It is a software development lifecycle with agents in it.
A person writes an order. The house is read and questions are answered. A
plan is drawn up, with a Decision4 class on every step. Work happens at many
tables at once. Each group goes to the pass. A reader tries to refute every
claim. Anything above the run's ceiling waits for a person. A person makes
final cut. And what the run learned goes in the regulars' book, and comes
back to the door with the next order.

So the café lays out nine stations around the room, as a loop:

| Station | Lifecycle | Who | What it draws from |
| --- | --- | --- | --- |
| The door | Requirements | a person | the order: the plan file's opening |
| The reading table | Analysis | an agent, and a person who answers its questions | `## Impact Analysis` in the plan |
| The planning desk | Design | an agent, and a person who approves | `## Implementation Plan`, the sidecar, the ceiling, `boundary-map.yaml` |
| The back tables | Build | the workers | the live transcripts and the workers' answers |
| The pass | Verify | the gates, then the barrier | the gates' verdicts, and any work sent back |
| The reader's corner | Review | the check, which holds no pen | each claim: held, not held or not provable |
| The held table | Decide | a person | the steps above the ceiling, and their handback |
| The counter | Release | a person | how the run ended, and what a person said |
| The regulars' book | Learn | everyone | the lessons of the run |

**A lamp burns only where a person decides.** Everywhere else the café is
dark, and the agents work by the cool glow of their own work. A lamp is dark
before the run reaches it, flickers when a person is needed there now, and
burns low once a person has decided there. A room full of glows and no lamps
is a dark factory. The point of this café is where the lamps are.

**Each step of the plan is a ticket.** It waits on the planning desk, goes
to its table while a worker has it, waits at the pass for the gate, carries
the reader's seal (amber held, grey not provable, red not held), and ends at
the counter, or at the held table.

The brass clock runs three minutes late, as it always has. The ledger at the
top keeps the real time.

## What it reads, and what it never does

The café only reads. It never runs a factory command, never writes a file,
and never listens beyond `127.0.0.1` unless you tell it to. A test proves the
workspace is unchanged after it has watched.

It reads the run with **the factory's own readers**, loaded from the
workspace it watches, so it can never disagree with the factory about what a
run did. From the plan's folder: the plan, its sidecar, its progress record
and its handback. From the run's transcript directory, where it finds one:
the journal and each agent's transcript, so it can show who is at work right
now, between the factory's polls.

It looks for transcripts where the factory keeps them:

- Claude Code: `~/.claude/projects/<project>/subagents/workflows/wf_<id>/`;
- the factory's Copilot runner: `$COPILOT_HOME/factory-runs/cp_<time>/`;
- the factory's own container: `.claude-home/` and `.copilot-home/` beside
  `workspace/`.

Name another with `--transcripts`. With none, it draws from the record
alone, and says so.

## Run it

You need Node 22 or later, and a checkout of the factory.

```zsh
git clone https://github.com/Habitat-Thinking/le-bon-mot-after-hours.git
cd le-bon-mot-after-hours
node bin/after-hours.js ~/code/russmiles/lights-on-software-factory/workspace --open
```

Options:

- `--plan plans/<name>.md`: the plan to watch (default: the one touched most
  recently);
- `--transcripts <dir>`: the run's transcript directory;
- `--replay --speed 20`: play a finished run back from its record, twenty
  times faster;
- `--port 4170`, `--host 127.0.0.1`, `--open`.

Click any station to read its records: the plan, the gates' verdicts, every
claim with its evidence, the handback, the lessons.

## A rehearsal, with no model

To try the café without a model or a sign-in, make a rehearsal:

```zsh
node rehearsal/rehearse.js --factory ~/code/russmiles/lights-on-software-factory/workspace --into /tmp/cafe-rehearsal --no-run
node bin/after-hours.js /tmp/cafe-rehearsal --open
```

Then run the command the first step prints. Everything in a rehearsal is
the factory's own (it validates the plan, writes the sidecar, generates and
runs the workflow, and records progress) except the agents' answers. They come
from a stand-in for `copilot` (`rehearsal/stand-in-copilot.mjs`), through the
factory's own `FACTORY_COPILOT` setting. The stand-in writes nothing, answers
slowly and unevenly, reports one deviation, gets one step sent back by the gate,
and leaves one claim the check cannot prove. The café marks a rehearsal as a
rehearsal: its transcripts name no model.

[DEMO.md](DEMO.md) has the steps for showing it to a room, beside a real run.

## Tests

```zsh
FACTORY_WORKSPACE=~/code/russmiles/lights-on-software-factory/workspace npm test
```

The tests make rehearsals with the factory, read them with the factory's
readers, and check the picture, the server's limits, and that nothing in the
workspace changes while the café watches.

## Credits

- The [lights-on software factory][factory] is Gojko Adzic's (MIT). The
  café reads Russ Miles's fork, which adds Decision4 classes and the
  Copilot runner.
- Le Bon Mot is the café of *A Software Enchiridion*, Russ Miles's
  publication. No character of its cast appears here.
- Decision4 is Habitat Thinking's (CC BY 4.0).
- The idea of walking a room through how an agent factory builds things owes
  something to Patrick Debois's
  [Carnival Factory](https://github.com/AINativeDev/Carnival-Factory), whose
  factory tour stops at one stall for each step.

The code is MIT licensed.

[factory]: https://github.com/gojko/lights-on-software-factory
