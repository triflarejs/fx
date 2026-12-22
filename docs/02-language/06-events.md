---
title: Events
description: Start scripts with hats such as when greenFlag, when keyPressed, broadcasts, and clones.
---

Scripts do not run just because they are in the file. Each script starts with a
**hat**: a `when ...` header that tells PenguinMod when to run the block stack.

```tfx
when greenFlag {
    looks.say("The game started!");
}
```

You can have as many scripts as you like in a sprite or on the stage. They run
independently.

## Core event hats

| Hat                               | When it runs                                                            |
| --------------------------------- | ----------------------------------------------------------------------- |
| `when greenFlag`                  | When the green flag is clicked.                                         |
| `when keyPressed("space")`        | When a key is pressed.                                                  |
| `when spriteClicked`              | When this sprite is clicked. `when thisSpriteClicked` is an alias.      |
| `when stageClicked`               | When the stage is clicked. Place it on the stage.                       |
| `when cloneStart`                 | When this sprite starts as a clone. `when startAsClone` is an alias.    |
| `when broadcast("name")`          | When the named broadcast is sent. `when broadcastReceived` is an alias. |
| `when backdropSwitchesTo("name")` | When the stage switches to the named backdrop.                          |
| `when loudnessGreaterThan(10)`    | When the microphone loudness goes above the value.                      |
| `when timerGreaterThan(5)`        | When the timer goes above the value.                                    |

### Key names

Use these strings in `when keyPressed(...)` and `sensing.keyPressed(...)`:

- `"space"`, `"enter"`, `"any"`
- `"up arrow"`, `"down arrow"`, `"left arrow"`, `"right arrow"`
- Single letters such as `"a"` and `"z"`
- Digits such as `"0"` through `"9"`

```tfx
when keyPressed("any") {
    looks.say("You pressed a key!");
}
```

## Broadcasts

A broadcast is a named message that scripts can listen for. Send it with
`events.broadcast` or `events.broadcastAndWait`:

```tfx
let playing = false;

when greenFlag {
    events.broadcast("Start Game");
}

when broadcast("Start Game") {
    playing = true;
    control.forever {
        motion.turnRight(1);
    }
}
```

The difference between the two commands:

- `events.broadcast("name")` starts every receiving script and continues at
  once.
- `events.broadcastAndWait("name")` starts every receiving script and waits
  until all of them finish before continuing.

```tfx
when greenFlag {
    events.broadcastAndWait("Show Intro");
    looks.say("Now the game begins!");
}
```

A broadcast name is plain text. Use the same spelling and capitals everywhere:
`"Start Game"` is not the same broadcast as `"start game"`.

## Clones

Create a clone with `control.clone` and give it its own `when cloneStart`
script:

```tfx
sprite "Bullet" {
    when greenFlag {
        control.clone("_myself_");
    }

    when cloneStart {
        repeat (10) {
            motion.changeY(10);
        }
        control.deleteThisClone();
    }
}
```

The clone's `when cloneStart` script runs in the new clone. The original sprite
does not run it. Each clone has its own copy of the sprite's local variables
and thread state, while global variables are shared with every clone.

## Hat arguments

Some hats take one value, such as a key, broadcast name, backdrop name, or
threshold:

```tfx
when backdropSwitchesTo("night") {
    looks.say("Good night!");
}

when timerGreaterThan(30) {
    control.stop("all");
}
```

Pass a literal value that the block's menu supports. The compiler shows an
error if the hat does not exist or its arguments do not match.

## Extension events

Extensions can define their own hats. They usually look like a block call after
`when`:

```tfx
when myExtension.onSomethingHappened {
    looks.say("It happened!");
}

when myExtension.received(value) {
    looks.say(value);
}
```

The exact name and arguments depend on the extension. Use
`fx catalog` to search for blocks and extension events; names from an extension
show up once the extension is loaded into the project.

## Calling a script from another script

You can't call a `when` script like a function. To start a script that reacts
to an event, send a broadcast that it listens for:

```tfx
when greenFlag {
    events.broadcast("Reset");
}

when broadcast("Reset") {
    looks.say("Ready!");
}
```

That keeps the script usable from a key press, a click, or another sprite.

Next, learn about [functions](/language/functions).
