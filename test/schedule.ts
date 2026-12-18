export type Deferred<T> = { promise: Promise<T>; resolve: (value: T) => void; reject: (error: unknown) => void };

export function deferred<T>(): Deferred<T> {
  const box: { resolve?: (value: T) => void; reject?: (error: unknown) => void } = {};
  const promise = new Promise<T>((resolve, reject) => Object.assign(box, { resolve, reject }));
  return { promise, resolve: (value) => box.resolve?.(value), reject: (error) => box.reject?.(error) };
}

export function gate<T>() {
  const started = deferred<undefined>();
  const answer = deferred<T>();
  return {
    started: started.promise,
    wait: () => {
      started.resolve(undefined);
      return answer.promise;
    },
    resolve: answer.resolve,
    reject: answer.reject,
  };
}

function permutations<T>(steps: T[]): T[][] {
  if (!steps.length) return [[]];
  return steps.flatMap((first, index) => {
    const rest = steps.filter((_, i) => i !== index);
    return permutations(rest).map((tail) => [first, ...tail]);
  });
}

export function schedules<const T extends string>(...events: T[]) {
  return permutations(events).map((order) => ({ name: order.join(" > "), order }));
}
