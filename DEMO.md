# Showing the café beside the factory

Three ways to show it, from safest to most real. Each puts the café on one
screen and the factory on the other. Paths assume the factory fork is at
`~/code/russmiles/lights-on-software-factory` and this repo at
`~/code/Habitat-Thinking/le-bon-mot-after-hours`; change them to suit.

## Before any of them

```zsh
cd ~/code/russmiles/lights-on-software-factory
git fetch origin
git checkout habitat
cd workspace
npm install
cd ~/code/Habitat-Thinking/le-bon-mot-after-hours
git pull
```

`npm install` in the factory's workspace gives its tools the two packages
they read the boundary map with. The café itself needs nothing installed.

## 1. A rehearsal: two minutes, no model, no sign-in

Safe anywhere, including offline. The run is the factory's own; only the
agents' answers come from a stand-in, and the café says so on screen
("Rehearsal · no model").

**Set it up** (terminal 1):

```zsh
cd ~/code/Habitat-Thinking/le-bon-mot-after-hours
node rehearsal/rehearse.js --factory ~/code/russmiles/lights-on-software-factory/workspace --into /tmp/cafe-demo --no-run
```

**Open the café** (terminal 2), and put the browser on the big screen:

```zsh
cd ~/code/Habitat-Thinking/le-bon-mot-after-hours
node bin/after-hours.js /tmp/cafe-demo --open
```

**Start the run** (terminal 1): paste the command the first step printed. For
a slower run to talk over, add `REHEARSAL_PACE=2` at the front of it.

**What to point at, in order:**

1. **Before you start it.** The door and the reading table are lit: a person
   wrote the order, and answered the reading's questions. The planning desk's
   lamp flickers: the plan waits for a person to approve it. Five tickets sit
   on the desk; one (3.1) is already set aside at the held table, because its
   class, Migrate, is above what any unattended run may close.
2. **The run starts.** The desk's lamp burns low: a person approved. Tickets
   go to the back tables, and the workers glow. No lamp lights back here:
   nobody is deciding anything at these tables.
3. **The pass.** The gate lights up in the hatch. It sends 1.3 back (the ✕),
   and the ticket returns to its table. Click the pass: the gate's own words.
4. **The reader's corner.** The check reads every claim and holds no pen.
   Three amber seals, and one grey: "the board lists dishes in menu order" is
   not provable, because no test reads the order. Click it: the evidence, and
   the repair it advises a person to make.
5. **The held table.** Its lamp flickers: a person is needed. Click it to read
   the handback.
6. **The counter.** The run has ended, and its lamp flickers: final cut is a
   person's. Make it, in terminal 1:

   ```zsh
   cd /tmp/cafe-demo
   node .claude/workflow/bin/record-progress.js plans/menu-board.md .copilot-home/factory-runs/cp_* --ended completed --said "Serve 1.1 to 2.1. The stored menu waits for its keeper."
   ```

   The counter's lamp burns low, your words appear there, and they go into
   the regulars' book with the run's other lessons.
7. **Say the point.** Count the lamps: five places where a person decides, in
   a run that did the rest on its own. It is not an assembly line. It is a
   lifecycle with agents in it.

## 2. Live, beside a real factory run

The same café, watching the factory work for real. Do it with a small plan
you have rehearsed.

**Open the café on the factory's workspace** (terminal 2):

```zsh
cd ~/code/Habitat-Thinking/le-bon-mot-after-hours
node bin/after-hours.js ~/code/russmiles/lights-on-software-factory/workspace --open
```

**Start the factory** (terminal 1), in its container, as its docs say:

```zsh
cd ~/code/russmiles/lights-on-software-factory
make claude
```

Then, in Claude Code, the factory's own flow:

1. Write the order in `plans/<name>.md`, a short paragraph. The door lights.
   The reading table's lamp flickers, waiting.
2. `/impact-analysis plans/<name>.md`. Answer its questions. When it writes
   its analysis, the reading table's lamp burns low.
3. `/plan-execution plans/<name>.md`. The tickets appear on the desk, each
   with its class; the desk's lamp flickers until you approve.
4. `/execute plans/<name>.md`. Watch the tickets move and the workers glow.
   The café reads the run's transcripts from `.claude-home/` beside
   `workspace/`, so it shows who is at work between the factory's polls.
5. When the run ends, make final cut at the counter, with your words:

   ```zsh
   node .claude/workflow/bin/record-progress.js plans/<name>.md <the run's transcript directory> --ended completed --said "<what you decided>"
   ```

**Under Copilot CLI**, use `make copilot` and run the generated workflow with
`node .claude/workflow/bin/run-copilot.js plans/<name>.md`. The café finds its
transcripts in `.copilot-home/factory-runs/`. Copilot's agents write their
transcripts when they finish, so a worker glows from the moment it starts, but
its last tool shows only at the end.

**If the café can't find the run's transcripts** (a container that keeps its
home somewhere else, for instance), it says "Watching the record" and draws
from the progress file alone, which the factory updates at each poll. Point it
at the transcripts with `--transcripts <dir>` if you can reach them.

## Beside a run of the agentic habitats demo kit

The demo kit runs the factory in its own containers, keeps each harness's
home under `~/demo-harness/`, and works in a copy under `~/demo-work/`. Point
the café at the copy, and at the kit's homes:

```zsh
CLAUDE_CONFIG_DIR=~/demo-harness/claude COPILOT_HOME=~/demo-harness/copilot \
  node bin/after-hours.js ~/demo-work/<the demo's copy> --open
```

The kit records progress every few seconds while its factory runs, so the
record keeps up even where the transcripts can't be read.

## 3. A replay, for a talk

Any finished run, played back from its record, with no factory running:

```zsh
node bin/after-hours.js ~/code/russmiles/lights-on-software-factory/workspace --plan plans/<name>.md --replay --speed 20
```

A replay draws from the record alone, so the tickets, gates, seals and lamps
move, but the workers' glow does not: that comes only from live transcripts.
It loops after a pause at the end.

## If something looks wrong

- **"No plan yet"**: the café found no `plans/*.md`. Name it with `--plan`.
- **A note at the bottom right**: the factory's readers could not load, or the
  live transcripts could not be read yet. The note says which. A torn line in
  a transcript clears at the next read.
- **The port is taken**: `--port 4171`.
- **Nothing moves**: check the run is writing to the workspace the café
  watches (the top line names the plan and run).
