---
title: Sprites and the stage
description: Declare sprites, costumes, sounds, backdrops, and their starting properties.
---

A sprite is a character or object in the project. The stage is the background
that holds global data and the scripts that aren't attached to a sprite.

## Declare a sprite

A sprite starts with its name in quotes. Inside the braces you can set its
properties and add variables, lists, functions, and scripts:

```tfx
sprite "Cat" {
    layer: 1;
    visible: true;
    x: 0;
    y: 0;
    size: 100;
    direction: 90;
    rotationStyle: "all around";
    draggable: false;
    costume: "idle";

    costumes: {
        idle: "../assets/cat.svg",
        happy: "../assets/cat-happy.svg"
    };

    sounds: {
        meow: "../assets/meow.wav"
    };

    let score = 0;

    when greenFlag {
        looks.switchCostume("idle");
    }
}
```

## Sprite properties

Properties set the sprite's starting state when the project loads. Put them at
the top of the sprite by convention.

| Property        | Type                  | Default        | What it does                                                          |
| --------------- | --------------------- | -------------- | --------------------------------------------------------------------- |
| `layer`         | number                | by file order  | Higher numbers are closer to the front.                               |
| `visible`       | `true` or `false`     | `true`         | Whether the sprite shows on the stage.                                |
| `x`             | number                | `0`            | Starting horizontal position.                                         |
| `y`             | number                | `0`            | Starting vertical position.                                           |
| `size`          | number                | `100`          | Starting size as a percentage.                                        |
| `direction`     | number                | `90`           | Starting direction in degrees.                                        |
| `rotationStyle` | string                | `"all around"` | `"all around"`, `"left-right"`, or `"don't rotate"`.                  |
| `draggable`     | `true` or `false`     | `false`        | Whether the player can drag the sprite with the mouse.                |
| `costume`       | string                | first costume  | Name of the costume the sprite starts with. Must exist in `costumes`. |
| `costumes`      | map of names to paths | none           | The sprite's costumes.                                                |
| `sounds`        | map of names to paths | none           | The sprite's sounds.                                                  |

`layer` sets which sprite is in front. A sprite with a higher `layer` number
draws on top of a sprite with a lower number. Sprites without `layer` follow
their declaration order in the project.

## Costumes and sounds

Costumes and sounds use a map: each entry has a name and a file path.

```tfx
costumes: {
    idle: "../assets/cat.svg",
    walk: "../assets/cat-walk.png"
};

sounds: {
    meow: "../assets/meow.wav",
    music: "../assets/song.mp3"
};
```

- Paths are relative to the `.tfx` file that declares them.
- Use SVG, PNG, or JPG for costumes.
- Use WAV or MP3 for sounds.
- The names in the map are the names you use in blocks, such as
  `looks.switchCostume("walk")` or `sound.play("meow")`.
- If you use another file format, Fx still tries to add it, but warns that
  PenguinMod expects SVG/PNG/JPG costumes and WAV/MP3 sounds (`FX702`).
- A file under `assets/` that no costume or sound uses gives an unused asset
  warning (`FX703`).

> **Tip:** Use simple names without punctuation for costumes and sounds. They
> are easier to type in blocks and to see in the PenguinMod menus.

## The stage

The stage holds:

- **Backdrops**, written with `costumes: { ... }`.
- **Sounds**, written with `sounds: { ... }`.
- **Global variables and lists**, shared by every sprite.
- **Stage functions**, called by stage scripts.
- **Scripts** that respond to events such as `when greenFlag` or
  `when backdropSwitchesTo("night")`.

You can write stage items inside `stage { ... }` or at the top level of any
file. Both examples below describe the same stage:

```tfx
stage {
    costumes: {
        night: "../assets/night.svg"
    };

    let nightMode = false;

    when greenFlag {
        nightMode = false;
        looks.switchBackdrop("night");
    }
}
```

```tfx
costumes: {
    night: "../assets/night.svg"
};

let nightMode = false;

when greenFlag {
    nightMode = false;
    looks.switchBackdrop("night");
}
```

A project can have only one `stage { ... }` block. If two files declare a
stage, the build stops with an error.

The stage also accepts a `monitor` property:

```tfx
monitor: "{\"id\":\"score\",\"mode\":\"default\",\"opcode\":\"data_variable\",\"params\":{\"VARIABLE\":\"score\"}}";
```

A `monitor` is a JSON string that describes a PenguinMod variable or list
monitor on the stage. It is mainly useful for advanced projects and for
recreating projects that were decompiled. Most hand-written projects don't
need it.

## Global and local data

Where you declare a variable decides who can use it:

| Declared in                                                    | Who can use it             |
| -------------------------------------------------------------- | -------------------------- |
| Top level of a file, at top level of `stage`, or in `stage {}` | Every sprite and the stage |
| Inside a `sprite { ... }` block                                | Only that sprite           |

Functions follow the same idea: a function declared in a sprite belongs to that
sprite, and a function declared on the stage belongs to the stage. A sprite
cannot call another sprite's function.

If a sprite declares a variable with the same name as a global variable, the
sprite's copy hides the global one inside that sprite. This works, but it is
easy to confuse, so the linter warns (`FX206`).

## Naming sprites in blocks

Some menus ask for a sprite by name. Use a string with the exact sprite name:

```tfx
motion.goTo("Cat");
if (sensing.touching("Cat")) {
    looks.say("Tag!");
}
looks.say(sensing.propertyOf("x position", "Cat"));
```

Use `"_stage_"` when an object menu should mean the stage:

```tfx
looks.say(sensing.propertyOf("backdrop name", "_stage_"));
```

Two sprites cannot share a name. If you want to split one sprite across files,
see [partial sprites](/getting-started/project-layout#split-a-sprite-across-files).

Next, learn about [variables and lists](/language/variables-and-lists).
