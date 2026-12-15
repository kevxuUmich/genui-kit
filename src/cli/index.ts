#!/usr/bin/env node
import { readArgs } from "./args";
import { runEval } from "./eval";

const command = readArgs(process.argv.slice(2));
if ("run" in command) {
  runEval(command.run).then(
    (code) => {
      process.exitCode = code;
    },
    (error: unknown) => {
      console.error(error);
      process.exitCode = 2;
    },
  );
} else {
  console.log(command.print);
  process.exitCode = command.code;
}
