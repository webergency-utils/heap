const { FuzzedDataProvider } = require('@jazzer.js/core');
const RawHeap = require('./dist/heap.cjs');
const Heap = RawHeap.default || RawHeap;

function verifyHeapInvariants(heap, compare, idGetter) {
  const data = heap.data;
  for (let i = 1; i < data.length; ++i) {
    const pi = (i - 1) >> 1;
    if (compare(data[i], data[pi]) < 0) {
      throw new Error(`Heap invariant violated at index ${i} (parent ${pi})`);
    }
  }
  if (heap.index && heap.index.size === data.length && idGetter) {
    for (let i = 0; i < data.length; ++i) {
      const id = idGetter(data[i]);
      if (heap.index.get(id) !== i) {
        throw new Error(`Index mismatch at ${i}: got ${heap.index.get(id)} for id=${id}`);
      }
    }
  }
}

function fuzzPrimitives(provider) {
  const compare = (a, b) => a < b ? -1 : (a > b ? 1 : 0);
  const heap = new Heap();
  const live = [];
  const numOperations = provider.consumeIntegralInRange(1, 120);

  for (let i = 0; i < numOperations; i++) {
    const op = provider.consumeIntegralInRange(0, 9);

    switch (op) {
      case 0: {
        const val = provider.consumeIntegralInRange(-5, 5);
        heap.push(val);
        live.push(val);
        break;
      }
      case 1: {
        const popped = heap.pop();
        if (popped !== undefined) {
          const idx = live.indexOf(popped);
          if (idx !== -1) live.splice(idx, 1);
        }
        break;
      }
      case 2: {
        if (heap.top() !== heap.peek()) {
          throw new Error('top() and peek() returned different primitives');
        }
        verifyHeapInvariants(heap, compare, (v) => v);
        break;
      }
      case 3: {
        if (live.length > 0 && provider.consumeBoolean()) {
          const target = provider.pickValue(live);
          if (!heap.update(target)) {
            throw new Error(`Expected update(${target}) to return true`);
          }
        } else if (heap.update(999)) {
          throw new Error('Expected update(999) to return false');
        }
        break;
      }
      case 4: {
        if (live.length > 0 && provider.consumeBoolean()) {
          const idx = provider.consumeIntegralInRange(0, live.length - 1);
          const target = live[idx];
          live.splice(idx, 1);
          if (!heap.delete(target)) {
            throw new Error(`Expected delete(${target}) to return true`);
          }
        } else if (heap.delete(999)) {
          throw new Error('Expected delete(999) to return false');
        }
        break;
      }
      case 5: {
        heap.sort();
        verifyHeapInvariants(heap, compare, (v) => v);
        break;
      }
      case 6: {
        const copy = heap.clone();
        if (copy.size !== heap.size) {
          throw new Error('Cloned primitive heap size mismatch');
        }
        break;
      }
      case 7: {
        heap.clear();
        live.length = 0;
        break;
      }
      case 8: {
        const val = provider.consumeIntegralInRange(-5, 5);
        const replaced = heap.replace(val);
        if (replaced !== undefined) {
          const idx = live.indexOf(replaced);
          if (idx !== -1) live.splice(idx, 1);
        }
        live.push(val);
        verifyHeapInvariants(heap, compare, (v) => v);
        break;
      }
      case 9: {
        const arr = heap.toArray();
        if (arr.length !== live.length) {
          throw new Error(`Primitive toArray length mismatch: ${arr.length} vs ${live.length}`);
        }
        for (let j = 1; j < arr.length; ++j) {
          if (compare(arr[j], arr[j - 1]) < 0) {
            throw new Error(`Primitive toArray order violation at ${j}: ${arr[j]} after ${arr[j - 1]}`);
          }
        }
        break;
      }
    }

    if (heap.size !== live.length) {
      throw new Error(`Primitive size mismatch: heap.size=${heap.size} vs live=${live.length}`);
    }
  }

  let prev = -Infinity;
  while (heap.size > 0) {
    const val = heap.pop();
    if (val < prev) {
      throw new Error(`Primitive pop order violation: ${val} after ${prev}`);
    }
    prev = val;
  }
}

module.exports.fuzz = function(data) {
  const provider = new FuzzedDataProvider(data);

  if (provider.consumeBoolean()) {
    fuzzPrimitives(provider);
    return;
  }

  const isMaxHeap = provider.consumeBoolean();
  const comparator = isMaxHeap
    ? (a, b) => b.priority - a.priority
    : (a, b) => a.priority - b.priority;
  const idGetter = (item) => item.id;

  const heap = new Heap(comparator, idGetter);
  const liveItems = [];
  let nextId = 1;

  // Optionally seed up to 80 items so size >= 64 exercises 2-pass incremental sort_updated()
  const seedCount = provider.consumeBoolean()
    ? provider.consumeIntegralInRange(64, 80)
    : 0;
  for (let i = 0; i < seedCount; i++) {
    const item = {
      id: 'id_' + nextId++,
      priority: provider.consumeIntegralInRange(-10000, 10000)
    };
    heap.push(item);
    liveItems.push(item);
  }

  const numOperations = provider.consumeIntegralInRange(1, 120);

  for (let i = 0; i < numOperations; i++) {
    const op = provider.consumeIntegralInRange(0, 12);

    switch (op) {
      case 0: {
        const item = {
          id: 'id_' + nextId++,
          priority: provider.consumeIntegralInRange(-10000, 10000)
        };
        heap.push(item);
        liveItems.push(item);
        break;
      }
      case 1: {
        const popped = heap.pop();
        if (popped !== undefined) {
          const idx = liveItems.indexOf(popped);
          if (idx !== -1) liveItems.splice(idx, 1);
        }
        break;
      }
      case 2: {
        const top = heap.top();
        const peek = heap.peek();
        if (top !== peek) {
          throw new Error('top() and peek() returned different items');
        }
        verifyHeapInvariants(heap, comparator, idGetter);
        break;
      }
      case 3: {
        if (liveItems.length > 0 && provider.consumeBoolean()) {
          const target = provider.pickValue(liveItems);
          if (!heap.has(target.id) || heap.get(target.id) !== target) {
            throw new Error(`Expected live item ${target.id} to be found by has()/get()`);
          }
        } else {
          const missingId = 'missing_' + provider.consumeIntegralInRange(0, 100);
          if (heap.has(missingId) || heap.get(missingId) !== undefined) {
            throw new Error('Unexpected match for missing ID');
          }
        }
        break;
      }
      case 4: {
        if (liveItems.length > 0 && provider.consumeBoolean()) {
          const idx = provider.consumeIntegralInRange(0, liveItems.length - 1);
          const target = liveItems[idx];
          const newPriority = provider.consumeIntegralInRange(-10000, 10000);
          if (provider.consumeBoolean()) {
            const replacement = { id: target.id, priority: newPriority };
            liveItems[idx] = replacement;
            if (!heap.update(replacement)) {
              throw new Error('Expected replacement update() on live item to return true');
            }
          } else {
            target.priority = newPriority;
            if (!heap.update(target)) {
              throw new Error('Expected update() on live item to return true');
            }
          }
        } else {
          const fake = { id: 'missing_' + nextId, priority: 0 };
          if (heap.update(fake)) {
            throw new Error('Expected update() on missing item to return false');
          }
        }
        break;
      }
      case 5: {
        if (liveItems.length > 0 && provider.consumeBoolean()) {
          const idx = provider.consumeIntegralInRange(0, liveItems.length - 1);
          const target = liveItems[idx];
          liveItems.splice(idx, 1);
          const deleteArg = provider.consumeBoolean()
            ? { id: target.id, priority: 0 }
            : target;
          if (!heap.delete(deleteArg)) {
            throw new Error('Expected delete() on live item to return true');
          }
        } else {
          const fake = { id: 'missing_' + nextId, priority: 0 };
          if (heap.delete(fake)) {
            throw new Error('Expected delete() on missing item to return false');
          }
        }
        break;
      }
      case 6: {
        heap.sort();
        verifyHeapInvariants(heap, comparator, idGetter);
        break;
      }
      case 7: {
        const copy = heap.clone();
        if (copy.size !== heap.size || copy.isEmpty !== heap.isEmpty) {
          throw new Error('Cloned heap size/isEmpty mismatch');
        }
        break;
      }
      case 8: {
        const values = Array.from(heap);
        if (values.length !== liveItems.length) {
          throw new Error('Iterator count mismatch with liveItems');
        }
        break;
      }
      case 9: {
        if (liveItems.length > 0) {
          const fromHeap = Heap.from(liveItems, comparator, idGetter);
          verifyHeapInvariants(fromHeap, comparator, idGetter);
        }
        break;
      }
      case 10: {
        heap.clear();
        liveItems.length = 0;
        if (!heap.isEmpty || heap.size !== 0) {
          throw new Error('Expected empty heap after clear()');
        }
        break;
      }
      case 11: {
        const item = {
          id: 'id_' + nextId++,
          priority: provider.consumeIntegralInRange(-10000, 10000)
        };
        const replaced = heap.replace(item);
        if (replaced !== undefined) {
          const idx = liveItems.indexOf(replaced);
          if (idx !== -1) liveItems.splice(idx, 1);
        }
        liveItems.push(item);
        verifyHeapInvariants(heap, comparator, idGetter);
        break;
      }
      case 12: {
        const arr = heap.toArray();
        if (arr.length !== liveItems.length) {
          throw new Error(`toArray length mismatch: ${arr.length} vs ${liveItems.length}`);
        }
        for (let j = 1; j < arr.length; ++j) {
          if (comparator(arr[j], arr[j - 1]) < 0) {
            throw new Error(`toArray order violation at ${j}: ${arr[j].priority} after ${arr[j - 1].priority}`);
          }
        }
        break;
      }
    }

    if (heap.size !== liveItems.length) {
      throw new Error(`Size mismatch: heap.size=${heap.size} vs liveItems=${liveItems.length}`);
    }
  }

  let prev = isMaxHeap ? Infinity : -Infinity;
  while (heap.size > 0) {
    const item = heap.pop();
    if (isMaxHeap ? item.priority > prev : item.priority < prev) {
      throw new Error(`Pop order violation: ${item.priority} after ${prev}`);
    }
    prev = item.priority;
  }
};
