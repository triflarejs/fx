---
title: JSON values
description: 'Store structured data with the JSON feature: objects, arrays, nested fields, and json.* blocks.'
---

Plain variables hold one value, and lists hold a flat sequence. When you need
structured data, such as a player profile or an inventory with names and
counts, turn on the JSON feature.

## Turn on the JSON feature

```bash
fx feature enable json
```

This writes the `json` feature file into `extensions/` and adds it to your
config:

```yaml
fx:
  features:
    json: './extensions/fx-json.js'
```

Keep the generated extension file in your project so builds and tests keep
working. See [Features](/extensions/features) for `fx feature update` and other
feature commands.

The JSON feature requires the vendored extension file to be present. If you
enable the feature with `fx.features.json: true` before the file exists, run
`fx feature update json` to write it.

## JSON values

JSON values are ordinary object and array literals in your code:

```tfx
let profile = {
    name: "Ada",
    level: 1,
    stats: {
        speed: 4,
        luck: 2
    },
    tags: ["fast", "sharp"],
    notes: null
};
```

- Objects use `{ key: value, ... }`. Keys can be bare names like `name` or
  strings like `"high score"`.
- Arrays use `[value, value, ...]`.
- Values can be numbers, text, `true`, `false`, objects, arrays, or `null`.
- Trailing commas are allowed: `{ a: 1, }` and `[1, 2,]` are fine.
- `null` is only valid inside a JSON value, not as a standalone expression in a
  normal block.

A JSON value lives inside a regular PenguinMod variable. The variable stores
the value as JSON text, and dot or bracket access reads fields from it.

Variable initializers must be constant: a literal JSON value with plain values.

```tfx
let settings = { volume: 80, music: true };
```

To build a value from variables, declare an empty value or plain starting value
first and fill it in a script:

```tfx
let profile = {};

when greenFlag {
    profile = { name: playerName, level: 1 };
}
```

## Reading fields

Use a dot for a named field, and square brackets for an array position or a
field name with spaces:

```tfx
when greenFlag {
    looks.say(profile.name);
    looks.say(profile.stats.speed);
    looks.say(profile["high score"]);
    looks.say(profile.tags[1]);
}
```

- Array positions start at **1**, just like PenguinMod lists.
- Bracket access needs a string or number literal inside the brackets, such as
  `profile["high score"]` or `profile.tags[2]`.

## Writing fields

Assign to a field with `=`, or with a compound assignment:

```tfx
let profile = {};
let playerName = "Ada";

when greenFlag {
    profile = { name: playerName, level: 1, tags: [] };

    profile.level += 1;             // grows a number field
    profile["high score"] += 5;     // fields with spaces work too
    profile.tags[2] = "sharp";      // arrays extend if the position is past the end

    delete profile.level;           // remove a field
}
```

The variable must already be declared with `let`, `cloud let`, or `list` (or be
a parameter). An assignment to an undeclared name is an error, and the linter
can insert a missing declaration with `fx lint --fix`.

### Dynamic keys and positions

If the key or position is stored in a variable, brackets won't work. Use the
`json.*` blocks instead:

Declare the key and result variables at the top level, then use them in the
script:

```tfx
let key = "level";
let oldLevel = 0;

when greenFlag {
    oldLevel = json.get(key, profile);
}
```

To change a field with a dynamic key, compute the new value and assign it back:

```tfx
profile = json.set(key, 10, profile);
```

For a nested value in an array:

```tfx
let index = 2;
let value = 0;

when greenFlag {
    value = json.arrayGet(index, profile.tags);
}
```

## There are no JSON method calls

You can't call a method on a JSON value:

```tfx
profile.tags.push("sharp");   // error: JSON method calls are not supported
```

Instead, the JSON extension provides blocks that return a changed copy. Assign
that result back to the variable or field:

```tfx
profile.tags = json.arrayPush("sharp", profile.tags);
```

## JSON blocks

These blocks come from the JSON extension. Blocks that change a value return a
new value instead of changing the old one, so assign the result back.

| Block                                   | What it does                                           |
| --------------------------------------- | ------------------------------------------------------ |
| `json.get(key, value)`                  | Reads a field by text key.                             |
| `json.set(key, newValue, value)`        | Returns a copy with a field set.                       |
| `json.delete(key, value)`               | Returns a copy without a field.                        |
| `json.hasKey(key, value)`               | Returns true if an object has the key.                 |
| `json.hasValue(value, target)`          | Returns true if an array or object contains the value. |
| `json.arrayGet(index, array)`           | Reads an item at a position.                           |
| `json.arraySet(value, index, array)`    | Returns a copy with an item replaced or added.         |
| `json.arrayPush(value, array)`          | Returns a copy with a value at the end.                |
| `json.arrayInsert(value, index, array)` | Returns a copy with a value inserted at a position.    |
| `json.arrayDelete(index, array)`        | Returns a copy without the item at a position.         |
| `json.arrayConcat(array1, array2)`      | Returns a copy with another array joined to the end.   |
| `json.arrayJoin(array, separator)`      | Joins array items into text.                           |
| `json.arrayReverse(array)`              | Returns a reversed copy of the array.                  |
| `json.arrayItemNumber(item, array)`     | Returns the position of an item in an array.           |
| `json.length(value)`                    | Returns the length of an array or object.              |
| `json.isValid(text)`                    | Returns true if text is valid JSON.                    |

Some JSON blocks in the catalog are advanced helpers, such as
`json.getAll`, `json.new`, `json.vmGetList`, and `json.vmSetList`. Browse
them with:

```bash
fx catalog json
```

## Example: an inventory

```tfx
let inventory = { items: [], coins: 0 };

when greenFlag {
    inventory = { items: [], coins: 10 };
    inventory.items = json.arrayPush("sword", inventory.items);
    inventory.coins += 5;
    looks.say(operators.join("Items: ", json.length(inventory.items)));
    looks.say(operators.join("Coins: ", inventory.coins));
}
```

> **Note:** Because JSON is saved inside a PenguinMod variable, it appears as
> text if you read the variable with `state.variable("inventory")` in a test.
> Read fields with `json.get` inside a project function, or compare the JSON
> text, when testing structured data.

Next, learn about [temporary variables](/language/temporary-variables).
