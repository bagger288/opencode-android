// oc-mobile: compatibility polyfills for older Android System WebView builds.
// Loaded before the app bundle (and imported by the module workers) so the
// pinned 2.0.27 UI runs on devices whose WebView predates ES2023/ES2024 methods.
(function (G) {
  'use strict';

  function define(obj, name, value) {
    if (!obj || typeof obj[name] === 'function') return;
    try {
      Object.defineProperty(obj, name, {
        value: value,
        writable: true,
        configurable: true,
      });
    } catch (e) {
      try {
        obj[name] = value;
      } catch (e2) {
        /* ignore */
      }
    }
  }

  function toInteger(value) {
    var n = Number(value);
    if (n !== n) return 0; // NaN
    if (n === 0 || n === Infinity || n === -Infinity) return n;
    return n < 0 ? Math.ceil(n) : Math.floor(n);
  }

  var AP = Array.prototype;

  function arrayAt(index) {
    var len = this.length >>> 0;
    var n = toInteger(index);
    if (n < 0) n += len;
    if (n < 0 || n >= len) return undefined;
    return this[n];
  }

  define(AP, 'at', arrayAt);

  define(AP, 'findLast', function findLast(predicate, thisArg) {
    if (typeof predicate !== 'function') throw new TypeError('predicate must be a function');
    var len = this.length >>> 0;
    for (var i = len - 1; i >= 0; i--) {
      if (predicate.call(thisArg, this[i], i, this)) return this[i];
    }
    return undefined;
  });

  define(AP, 'findLastIndex', function findLastIndex(predicate, thisArg) {
    if (typeof predicate !== 'function') throw new TypeError('predicate must be a function');
    var len = this.length >>> 0;
    for (var i = len - 1; i >= 0; i--) {
      if (predicate.call(thisArg, this[i], i, this)) return i;
    }
    return -1;
  });

  define(AP, 'toReversed', function toReversed() {
    var copy = AP.slice.call(this);
    copy.reverse();
    return copy;
  });

  define(AP, 'toSorted', function toSorted(compareFn) {
    var copy = AP.slice.call(this);
    copy.sort(compareFn);
    return copy;
  });

  define(AP, 'toSpliced', function toSpliced() {
    var copy = AP.slice.call(this);
    copy.splice.apply(copy, arguments);
    return copy;
  });

  define(AP, 'with', function (index, value) {
    var len = this.length >>> 0;
    var n = toInteger(index);
    if (n < 0) n += len;
    if (n < 0 || n >= len) throw new RangeError('Invalid index');
    var copy = AP.slice.call(this);
    copy[n] = value;
    return copy;
  });

  if (typeof Uint8Array !== 'undefined') {
    var TypedArrayProto = Object.getPrototypeOf(Uint8Array.prototype);
    if (TypedArrayProto) define(TypedArrayProto, 'at', arrayAt);
  }

  define(String.prototype, 'at', function at(index) {
    var s = String(this);
    var len = s.length;
    var n = toInteger(index);
    if (n < 0) n += len;
    if (n < 0 || n >= len) return undefined;
    return s.charAt(n);
  });

  define(String.prototype, 'replaceAll', function replaceAll(searchValue, replaceValue) {
    if (searchValue instanceof RegExp) {
      if (!searchValue.global) {
        throw new TypeError('replaceAll must be called with a global RegExp');
      }
      return this.replace(searchValue, replaceValue);
    }
    var str = String(this);
    var search = String(searchValue);
    var escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return str.replace(new RegExp(escaped, 'g'), replaceValue);
  });

  define(Object, 'hasOwn', function hasOwn(obj, prop) {
    if (obj == null) throw new TypeError('Cannot convert undefined or null to object');
    return Object.prototype.hasOwnProperty.call(Object(obj), prop);
  });

  define(Object, 'groupBy', function groupBy(items, callbackfn) {
    if (items == null || typeof callbackfn !== 'function') {
      throw new TypeError('Object.groupBy requires an iterable and a callback');
    }
    var obj = Object.create(null);
    var i = 0;
    for (var item of items) {
      var key = callbackfn(item, i++);
      if (Object.prototype.hasOwnProperty.call(obj, key)) obj[key].push(item);
      else obj[key] = [item];
    }
    return obj;
  });

  define(Map, 'groupBy', function groupBy(items, callbackfn) {
    if (items == null || typeof callbackfn !== 'function') {
      throw new TypeError('Map.groupBy requires an iterable and a callback');
    }
    var map = new Map();
    var i = 0;
    for (var item of items) {
      var key = callbackfn(item, i++);
      if (map.has(key)) map.get(key).push(item);
      else map.set(key, [item]);
    }
    return map;
  });

  define(Promise, 'withResolvers', function withResolvers() {
    var resolve, reject;
    var promise = new Promise(function (res, rej) {
      resolve = res;
      reject = rej;
    });
    return { promise: promise, resolve: resolve, reject: reject };
  });

  define(Promise, 'try', function try_(callback) {
    var args = Array.prototype.slice.call(arguments, 1);
    return new Promise(function (resolve) {
      resolve(callback.apply(undefined, args));
    });
  });

  define(Promise, 'any', function any(iterable) {
    return new Promise(function (resolve, reject) {
      var items = Array.from(iterable);
      var errors = new Array(items.length);
      var remaining = items.length;
      var settled = false;
      if (remaining === 0) {
        var empty = new Error('All promises were rejected');
        empty.name = 'AggregateError';
        empty.errors = [];
        reject(empty);
        return;
      }
      items.forEach(function (item, index) {
        Promise.resolve(item).then(
          function (value) {
            if (settled) return;
            settled = true;
            resolve(value);
          },
          function (err) {
            errors[index] = err;
            remaining--;
            if (remaining === 0 && !settled) {
              settled = true;
              var agg = new Error('All promises were rejected');
              agg.name = 'AggregateError';
              agg.errors = errors;
              reject(agg);
            }
          },
        );
      });
    });
  });

  var C = G.crypto;
  if (C && typeof C.randomUUID !== 'function') {
    define(C, 'randomUUID', function randomUUID() {
      var bytes = new Uint8Array(16);
      if (typeof C.getRandomValues === 'function') {
        C.getRandomValues(bytes);
      } else {
        for (var i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
      }
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      var hex = [];
      for (var j = 0; j < 16; j++) hex.push((bytes[j] + 0x100).toString(16).slice(1));
      return (
        hex.slice(0, 4).join('') +
        '-' +
        hex.slice(4, 6).join('') +
        '-' +
        hex.slice(6, 8).join('') +
        '-' +
        hex.slice(8, 10).join('') +
        '-' +
        hex.slice(10, 16).join('')
      );
    });
  }

  if (typeof WeakMap !== 'undefined') {
    function cloneValue(value, seen) {
      if (value === null) return value;
      var type = typeof value;
      if (type !== 'object') {
        if (type === 'function') throw new TypeError('Value could not be cloned');
        return value;
      }
      if (seen.has(value)) return seen.get(value);

      if (value instanceof Date) return new Date(value.getTime());
      if (value instanceof RegExp) {
        var rg = new RegExp(value.source, value.flags);
        rg.lastIndex = value.lastIndex;
        return rg;
      }
      if (typeof ArrayBuffer !== 'undefined' && value instanceof ArrayBuffer) return value.slice(0);
      if (typeof SharedArrayBuffer !== 'undefined' && value instanceof SharedArrayBuffer) return value.slice(0);
      if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(value)) {
        if (value instanceof DataView) {
          var dvBuffer = cloneValue(value.buffer, seen);
          return new DataView(dvBuffer, value.byteOffset, value.byteLength);
        }
        var ab = value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength);
        return new value.constructor(ab);
      }
      if (value instanceof Map) {
        var map = new Map();
        seen.set(value, map);
        value.forEach(function (v, k) {
          map.set(cloneValue(k, seen), cloneValue(v, seen));
        });
        return map;
      }
      if (value instanceof Set) {
        var set = new Set();
        seen.set(value, set);
        value.forEach(function (v) {
          set.add(cloneValue(v, seen));
        });
        return set;
      }
      if (value instanceof Error) {
        var err;
        try {
          err = new value.constructor(value.message);
        } catch (e) {
          err = new Error(value.message);
        }
        seen.set(value, err);
        if (value.name !== undefined) err.name = value.name;
        if ('stack' in value) err.stack = value.stack;
        if (Object.prototype.hasOwnProperty.call(value, 'cause')) err.cause = cloneValue(value.cause, seen);
        if (Object.prototype.hasOwnProperty.call(value, 'code')) err.code = value.code;
        return err;
      }
      if (Array.isArray(value)) {
        var arr = [];
        seen.set(value, arr);
        arr.length = value.length;
        for (var i = 0; i < value.length; i++) {
          if (i in value) arr[i] = cloneValue(value[i], seen);
        }
        return arr;
      }
      var proto = Object.getPrototypeOf(value);
      var out = proto === null ? Object.create(null) : {};
      seen.set(value, out);
      var keys = Object.keys(value);
      for (var k = 0; k < keys.length; k++) {
        out[keys[k]] = cloneValue(value[keys[k]], seen);
      }
      return out;
    }

    define(G, 'structuredClone', function structuredClone(value) {
      return cloneValue(value, new WeakMap());
    });
  }

  if (typeof AbortSignal !== 'undefined') {
    define(AbortSignal, 'timeout', function timeout(ms) {
      var ctrl = new AbortController();
      setTimeout(function () {
        var reason;
        try {
          reason = new DOMException('The operation timed out.', 'TimeoutError');
        } catch (e) {
          reason = new Error('The operation timed out.');
          reason.name = 'TimeoutError';
        }
        try {
          ctrl.abort(reason);
        } catch (e2) {
          ctrl.abort();
        }
      }, ms);
      return ctrl.signal;
    });

    define(AbortSignal, 'any', function any(signals) {
      var ctrl = new AbortController();
      var list = Array.from(signals);
      function abortWith(reason) {
        if (ctrl.signal.aborted) return;
        try {
          ctrl.abort(reason);
        } catch (e) {
          ctrl.abort();
        }
      }
      for (var i = 0; i < list.length; i++) {
        if (list[i].aborted) {
          abortWith(list[i].reason);
          return ctrl.signal;
        }
      }
      list.forEach(function (sig) {
        sig.addEventListener('abort', function () { abortWith(sig.reason); }, { once: true });
      });
      return ctrl.signal;
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof self !== 'undefined' ? self : this);
