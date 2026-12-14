// The Arduino language for the editor: syntax colouring like the desktop IDE 2, plus
// completions and hover help for the Arduino API.
const CONTROL = ['if', 'else', 'for', 'while', 'do', 'switch', 'case', 'default', 'break', 'continue', 'return', 'goto', 'try', 'catch', 'throw'];
const TYPES = ['void', 'int', 'float', 'double', 'char', 'bool', 'boolean', 'byte', 'word', 'long', 'short', 'unsigned', 'signed', 'const', 'static', 'volatile', 'struct', 'class', 'enum', 'union', 'typedef', 'extern', 'inline', 'auto', 'register', 'String', 'size_t', 'int8_t', 'int16_t', 'int32_t', 'int64_t', 'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t', 'public', 'private', 'protected', 'virtual', 'override', 'template', 'typename', 'namespace', 'using', 'new', 'delete', 'this', 'sizeof', 'constexpr', 'mutable', 'operator', 'friend', 'explicit', 'PROGMEM', 'array', 'string'];
const CONSTANTS = ['HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'INPUT_PULLDOWN', 'LED_BUILTIN', 'true', 'false', 'nullptr', 'NULL', 'PI', 'HALF_PI', 'TWO_PI', 'DEG_TO_RAD', 'RAD_TO_DEG', 'MSBFIRST', 'LSBFIRST', 'CHANGE', 'RISING', 'FALLING', 'DEC', 'HEX', 'OCT', 'BIN', 'DEFAULT', 'INTERNAL', 'EXTERNAL', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'SERIAL_8N1'];
const SUPPORT = ['Serial', 'Serial1', 'Serial2', 'Serial3', 'SerialUSB', 'Wire', 'SPI', 'EEPROM', 'Keyboard', 'Mouse', 'Servo', 'SoftwareSerial', 'WiFi', 'LiquidCrystal', 'Stepper'];

export function registerArduino(monaco) {
  monaco.languages.register({ id: 'arduino', extensions: ['.ino', '.pde', '.h', '.cpp', '.c'] });
  monaco.languages.setLanguageConfiguration('arduino', {
    comments: { lineComment: '//', blockComment: ['/*', '*/'] },
    brackets: [['{', '}'], ['[', ']'], ['(', ')']],
    autoClosingPairs: [{ open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' }, { open: '"', close: '"', notIn: ['string'] }, { open: "'", close: "'", notIn: ['string', 'comment'] }, { open: '/*', close: ' */', notIn: ['string'] }],
    surroundingPairs: [{ open: '{', close: '}' }, { open: '[', close: ']' }, { open: '(', close: ')' }, { open: '"', close: '"' }, { open: "'", close: "'" }],
    indentationRules: { increaseIndentPattern: /^.*\{[^}"']*$/, decreaseIndentPattern: /^\s*\}/ },
    onEnterRules: [{ beforeText: /^\s*\/\*\*(?!\/)([^*]|\*(?!\/))*$/, afterText: /^\s*\*\/$/, action: { indentAction: monaco.languages.IndentAction.IndentOutdent, appendText: ' * ' } }],
    folding: { markers: { start: /^\s*#pragma\s+region\b/, end: /^\s*#pragma\s+endregion\b/ } },
  });
  monaco.languages.setMonarchTokensProvider('arduino', {
    control: CONTROL, types: TYPES, constants: CONSTANTS, support: SUPPORT,
    tokenizer: {
      root: [
        [/^\s*#\s*include/, { token: 'keyword.directive', next: '@include' }],
        [/^\s*#\s*\w+/, 'keyword.directive'],
        [/[a-zA-Z_]\w*(?=\s*\()/, { cases: { '@control': 'keyword.control', '@types': 'type', '@support': 'support', '@default': 'function' } }],
        [/[a-zA-Z_]\w*/, { cases: { '@control': 'keyword.control', '@types': 'type', '@constants': 'constant', '@support': 'support', '@default': 'identifier' } }],
        { include: '@whitespace' },
        [/\d*\.\d+([eE][-+]?\d+)?[fFlL]?/, 'number'],
        [/0[xX][0-9a-fA-F']+[uUlL]*/, 'number'],
        [/0[bB][01']+[uUlL]*/, 'number'],
        [/\d[\d']*[uUlL]*/, 'number'],
        [/"([^"\\]|\\.)*$/, 'string.invalid'],
        [/"/, 'string', '@string'],
        [/'(\\.|[^\\'])'/, 'string.char'],
        [/[{}()[\]]/, 'delimiter.bracket'],
        [/[;,.]/, 'delimiter'],
        [/[=><!~?:&|+\-*/^%]+/, 'operator'],
      ],
      include: [
        [/\s*<[^>]*>/, 'string', '@pop'],
        [/\s*"[^"]*"/, 'string', '@pop'],
        [/./, '', '@pop'],
      ],
      whitespace: [[/[ \t\r\n]+/, ''], [/\/\*/, 'comment', '@comment'], [/\/\/.*$/, 'comment']],
      comment: [[/[^/*]+/, 'comment'], [/\*\//, 'comment', '@pop'], [/[/*]/, 'comment']],
      string: [[/[^\\"]+/, 'string'], [/\\./, 'string.escape'], [/"/, 'string', '@pop']],
    },
  });

  // Themes from the desktop IDE's token colours.
  monaco.editor.defineTheme('arduino-light', {
    base: 'vs', inherit: true,
    rules: [
      { token: '', foreground: '434f54' },
      { token: 'identifier', foreground: '434f54' },
      { token: 'comment', foreground: '95a5a6' },
      { token: 'type', foreground: '00979D' },
      { token: 'support', foreground: '00979D' },
      { token: 'string.char', foreground: '00979D' },
      { token: 'function', foreground: 'D35400' },
      { token: 'string', foreground: '005C5F' },
      { token: 'string.escape', foreground: '005C5F' },
      { token: 'constant', foreground: '00979D' },
      { token: 'number', foreground: '005C5F' },
      { token: 'keyword.control', foreground: '728E00' },
      { token: 'keyword.directive', foreground: '728E00' },
      { token: 'operator', foreground: '434f54' },
      { token: 'delimiter', foreground: '434f54' },
      { token: 'delimiter.bracket', foreground: '434f54' },
    ],
    colors: {
      'editor.background': '#ffffff', 'editor.foreground': '#4e5b61', 'editor.lineHighlightBackground': '#434f5410', 'editor.selectionBackground': '#7fcbcdb3',
      'editorCursor.foreground': '#4e5b61', 'editorLineNumber.foreground': '#95a5a6', 'editorLineNumber.activeForeground': '#4e5b61', 'editorWidget.background': '#f7f9f9',
      'editorIndentGuide.background1': '#ecf1f1', 'editorBracketHighlight.foreground1': '#434f54', 'editorBracketHighlight.foreground2': '#434f54', 'editorBracketHighlight.foreground3': '#434f54', 'editorBracketHighlight.foreground4': '#434f54', 'editorBracketHighlight.foreground5': '#434f54', 'editorBracketHighlight.foreground6': '#434f54', 'editorBracketMatch.background': '#7fcbcd40', 'editorBracketMatch.border': '#7fcbcd', 'editorError.foreground': '#da5b4a', 'editorWarning.foreground': '#c29500',
    },
  });
  monaco.editor.defineTheme('arduino-dark', {
    base: 'vs-dark', inherit: true,
    rules: [
      { token: '', foreground: 'dae3e3' },
      { token: 'identifier', foreground: 'dae3e3' },
      { token: 'comment', foreground: '7f8c8d' },
      { token: 'type', foreground: '0ca1a6' },
      { token: 'support', foreground: '0ca1a6' },
      { token: 'string.char', foreground: '0ca1a6' },
      { token: 'function', foreground: 'F39C12' },
      { token: 'string', foreground: '7fcbcd' },
      { token: 'constant', foreground: '7fcbcd' },
      { token: 'number', foreground: '7fcbcd' },
      { token: 'keyword.control', foreground: 'C586C0' },
      { token: 'keyword.directive', foreground: 'C586C0' },
      { token: 'delimiter', foreground: 'dae3e3' },
      { token: 'delimiter.bracket', foreground: 'dae3e3' },
      { token: 'operator', foreground: 'dae3e3' },
    ],
    colors: {
      'editor.background': '#1f272a', 'editor.foreground': '#dae3e3', 'editor.lineHighlightBackground': '#434f5420', 'editor.selectionBackground': '#00818480',
      'editorCursor.foreground': '#dae3e3', 'editorBracketHighlight.foreground1': '#dae3e3', 'editorBracketHighlight.foreground2': '#dae3e3', 'editorBracketHighlight.foreground3': '#dae3e3', 'editorBracketHighlight.foreground4': '#dae3e3', 'editorBracketHighlight.foreground5': '#dae3e3', 'editorBracketHighlight.foreground6': '#dae3e3', 'editorLineNumber.foreground': '#4e5b61', 'editorLineNumber.activeForeground': '#dae3e3', 'editorWidget.background': '#171e21',
    },
  });

  const API = [
    ['pinMode', 'pinMode(${1:pin}, ${2|OUTPUT,INPUT,INPUT_PULLUP|})', 'void pinMode(uint8_t pin, uint8_t mode)', 'Configures the specified pin to behave either as an input or an output.'],
    ['digitalWrite', 'digitalWrite(${1:pin}, ${2|HIGH,LOW|})', 'void digitalWrite(uint8_t pin, uint8_t val)', 'Write a HIGH or a LOW value to a digital pin.'],
    ['digitalRead', 'digitalRead(${1:pin})', 'int digitalRead(uint8_t pin)', 'Reads the value from a specified digital pin, either HIGH or LOW.'],
    ['analogRead', 'analogRead(${1:A0})', 'int analogRead(uint8_t pin)', 'Reads the value from the specified analog pin (0-1023 on most AVR boards).'],
    ['analogWrite', 'analogWrite(${1:pin}, ${2:value})', 'void analogWrite(uint8_t pin, int val)', 'Writes an analog value (PWM wave, 0-255) to a pin marked ~.'],
    ['analogReference', 'analogReference(${1|DEFAULT,INTERNAL,EXTERNAL|})', 'void analogReference(uint8_t mode)', 'Configures the reference voltage used for analog input.'],
    ['delay', 'delay(${1:ms})', 'void delay(unsigned long ms)', 'Pauses the program for the amount of time (in milliseconds).'],
    ['delayMicroseconds', 'delayMicroseconds(${1:us})', 'void delayMicroseconds(unsigned int us)', 'Pauses the program for the amount of time (in microseconds).'],
    ['millis', 'millis()', 'unsigned long millis(void)', 'Number of milliseconds passed since the board began running the current program.'],
    ['micros', 'micros()', 'unsigned long micros(void)', 'Number of microseconds since the board began running the current program.'],
    ['map', 'map(${1:value}, ${2:fromLow}, ${3:fromHigh}, ${4:toLow}, ${5:toHigh})', 'long map(long value, long fromLow, long fromHigh, long toLow, long toHigh)', 'Re-maps a number from one range to another.'],
    ['constrain', 'constrain(${1:x}, ${2:a}, ${3:b})', 'constrain(x, a, b)', 'Constrains a number to be within a range.'],
    ['min', 'min(${1:x}, ${2:y})', 'min(x, y)', 'Calculates the minimum of two numbers.'],
    ['max', 'max(${1:x}, ${2:y})', 'max(x, y)', 'Calculates the maximum of two numbers.'],
    ['abs', 'abs(${1:x})', 'abs(x)', 'Calculates the absolute value of a number.'],
    ['pow', 'pow(${1:base}, ${2:exponent})', 'double pow(double base, double exponent)', 'Calculates the value of a number raised to a power.'],
    ['sqrt', 'sqrt(${1:x})', 'double sqrt(double x)', 'Calculates the square root of a number.'],
    ['random', 'random(${1:min}, ${2:max})', 'long random(long min, long max)', 'Generates pseudo-random numbers.'],
    ['randomSeed', 'randomSeed(${1:analogRead(A0)})', 'void randomSeed(unsigned long seed)', 'Initializes the pseudo-random number generator.'],
    ['tone', 'tone(${1:pin}, ${2:frequency}, ${3:duration})', 'void tone(uint8_t pin, unsigned int frequency, unsigned long duration = 0)', 'Generates a square wave of the specified frequency on a pin.'],
    ['noTone', 'noTone(${1:pin})', 'void noTone(uint8_t pin)', 'Stops the generation of a square wave triggered by tone().'],
    ['pulseIn', 'pulseIn(${1:pin}, ${2|HIGH,LOW|}, ${3:timeout})', 'unsigned long pulseIn(uint8_t pin, uint8_t state, unsigned long timeout = 1000000L)', 'Reads a pulse (HIGH or LOW) on a pin, in microseconds.'],
    ['shiftOut', 'shiftOut(${1:dataPin}, ${2:clockPin}, ${3|MSBFIRST,LSBFIRST|}, ${4:value})', 'void shiftOut(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder, uint8_t val)', 'Shifts out a byte of data one bit at a time.'],
    ['shiftIn', 'shiftIn(${1:dataPin}, ${2:clockPin}, ${3|MSBFIRST,LSBFIRST|})', 'uint8_t shiftIn(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder)', 'Shifts in a byte of data one bit at a time.'],
    ['attachInterrupt', 'attachInterrupt(digitalPinToInterrupt(${1:pin}), ${2:ISR}, ${3|CHANGE,RISING,FALLING,LOW|})', 'void attachInterrupt(uint8_t interruptNum, void (*userFunc)(void), int mode)', 'Runs a function when a pin changes.'],
    ['detachInterrupt', 'detachInterrupt(digitalPinToInterrupt(${1:pin}))', 'void detachInterrupt(uint8_t interruptNum)', 'Turns off the given interrupt.'],
    ['interrupts', 'interrupts()', 'interrupts()', 'Re-enables interrupts.'],
    ['noInterrupts', 'noInterrupts()', 'noInterrupts()', 'Disables interrupts.'],
    ['bitRead', 'bitRead(${1:x}, ${2:n})', 'bitRead(value, bit)', 'Reads a bit of a number.'],
    ['bitWrite', 'bitWrite(${1:x}, ${2:n}, ${3:b})', 'bitWrite(value, bit, bitvalue)', 'Writes a bit of a numeric variable.'],
    ['bitSet', 'bitSet(${1:x}, ${2:n})', 'bitSet(value, bit)', 'Sets (writes a 1 to) a bit of a numeric variable.'],
    ['bitClear', 'bitClear(${1:x}, ${2:n})', 'bitClear(value, bit)', 'Clears (writes a 0 to) a bit of a numeric variable.'],
  ];
  const SERIAL = [
    ['begin', 'begin(${1|9600,115200,57600,38400,19200,4800|})', 'void begin(unsigned long baud)', 'Sets the data rate in bits per second (baud) for serial data transmission.'],
    ['print', 'print(${1:val})', 'size_t print(val)', 'Prints data to the serial port as human-readable ASCII text.'],
    ['println', 'println(${1:val})', 'size_t println(val)', 'Prints data followed by a carriage return and newline.'],
    ['available', 'available()', 'int available(void)', 'Get the number of bytes (characters) available for reading.'],
    ['read', 'read()', 'int read(void)', 'Reads incoming serial data (-1 if none).'],
    ['peek', 'peek()', 'int peek(void)', 'Returns the next byte without removing it.'],
    ['write', 'write(${1:val})', 'size_t write(uint8_t)', 'Writes binary data to the serial port.'],
    ['flush', 'flush()', 'void flush(void)', 'Waits for the transmission of outgoing serial data to complete.'],
    ['readString', 'readString()', 'String readString()', 'Reads characters into a String.'],
    ['readStringUntil', "readStringUntil('${1:\\n}')", 'String readStringUntil(char terminator)', 'Reads characters into a String until the terminator.'],
    ['readBytes', 'readBytes(${1:buffer}, ${2:length})', 'size_t readBytes(char *buffer, size_t length)', 'Reads characters into a buffer.'],
    ['parseInt', 'parseInt()', 'long parseInt()', 'Looks for the next valid integer in the incoming serial.'],
    ['parseFloat', 'parseFloat()', 'float parseFloat()', 'Returns the first valid floating point number.'],
    ['setTimeout', 'setTimeout(${1:ms})', 'void setTimeout(unsigned long time)', 'Sets the maximum milliseconds to wait for serial data.'],
    ['end', 'end()', 'void end()', 'Disables serial communication.'],
  ];
  const SNIPPETS = [
    ['setup/loop', 'void setup() {\n\t$1\n}\n\nvoid loop() {\n\t$0\n}', 'An empty sketch.'],
    ['for', 'for (int ${1:i} = 0; ${1:i} < ${2:count}; ${1:i}++) {\n\t$0\n}', 'For loop.'],
    ['if', 'if (${1:condition}) {\n\t$0\n}', 'If statement.'],
    ['while', 'while (${1:condition}) {\n\t$0\n}', 'While loop.'],
    ['switch', 'switch (${1:value}) {\n\tcase ${2:1}:\n\t\t$0\n\t\tbreak;\n\tdefault:\n\t\tbreak;\n}', 'Switch statement.'],
    ['every N ms', 'static unsigned long last${1:Tick} = 0;\nif (millis() - last${1:Tick} >= ${2:1000}) {\n\tlast${1:Tick} = millis();\n\t$0\n}', 'Run code on a timer without delay().'],
  ];
  const strip = (s) => s.replace(/\$\{\d+(:|\|)([^}|]*)[^}]*\}/g, '$2').replace(/\$\d/g, '');
  monaco.languages.registerCompletionItemProvider('arduino', {
    triggerCharacters: ['.'],
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const line = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      const K = monaco.languages.CompletionItemKind;
      const rule = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
      if (/\bSerial\d?\.\w*$/.test(line) || /\bSerialUSB\.\w*$/.test(line)) {
        return { suggestions: SERIAL.map(([label, ins, sig, doc]) => ({ label, kind: K.Method, insertText: ins, insertTextRules: rule, detail: sig, documentation: doc, range })) };
      }
      if (/\.\w*$/.test(line)) return { suggestions: [] };
      const items = API.map(([label, ins, sig, doc]) => ({ label, kind: K.Function, insertText: ins, insertTextRules: rule, detail: sig, documentation: doc, range }));
      for (const [label, ins, doc] of SNIPPETS) items.push({ label, kind: K.Snippet, insertText: ins, insertTextRules: rule, documentation: doc, range });
      for (const w of CONSTANTS) items.push({ label: w, kind: K.Constant, insertText: w, range });
      for (const w of TYPES) items.push({ label: w, kind: K.Keyword, insertText: w, range });
      for (const w of CONTROL) items.push({ label: w, kind: K.Keyword, insertText: w, range });
      for (const w of SUPPORT) items.push({ label: w, kind: K.Class, insertText: w, range });
      // Words already in the file.
      const seen = new Set(items.map((i) => i.label));
      for (const m of model.getValue().matchAll(/\b[A-Za-z_]\w{2,}\b/g)) if (!seen.has(m[0])) { seen.add(m[0]); items.push({ label: m[0], kind: K.Text, insertText: m[0], range }); }
      return { suggestions: items };
    },
  });
  const docs = {};
  for (const [l, , sig, d] of API) docs[l] = `\`\`\`cpp\n${sig}\n\`\`\`\n${d}`;
  const sdocs = {};
  for (const [l, , sig, d] of SERIAL) sdocs[l] = `\`\`\`cpp\n${sig}\n\`\`\`\n${d}`;
  monaco.languages.registerHoverProvider('arduino', {
    provideHover(model, position) {
      const w = model.getWordAtPosition(position);
      if (!w) return null;
      const before = model.getLineContent(position.lineNumber).slice(0, w.startColumn - 1);
      const d = /Serial\d?\.$/.test(before) ? sdocs[w.word] : docs[w.word];
      if (!d) return null;
      return { range: new monaco.Range(position.lineNumber, w.startColumn, position.lineNumber, w.endColumn), contents: [{ value: d }] };
    },
  });
  // Signature help for the Arduino functions.
  monaco.languages.registerSignatureHelpProvider('arduino', {
    signatureHelpTriggerCharacters: ['(', ','],
    provideSignatureHelp(model, position) {
      const text = model.getValueInRange({ startLineNumber: position.lineNumber, startColumn: 1, endLineNumber: position.lineNumber, endColumn: position.column });
      let depth = 0, i = text.length - 1, commas = 0;
      for (; i >= 0; i--) { const c = text[i]; if (c === ')') depth++; else if (c === '(') { if (!depth) break; depth--; } else if (c === ',' && !depth) commas++; }
      if (i < 0) return null;
      const m = text.slice(0, i).match(/(Serial\d?\.)?(\w+)\s*$/);
      if (!m) return null;
      const entry = (m[1] ? SERIAL : API).find((x) => x[0] === m[2]);
      if (!entry) return null;
      const sig = entry[2];
      const params = (sig.match(/\(([^)]*)\)/)?.[1] || '').split(',').map((p) => p.trim()).filter((p) => p && p !== 'void');
      return { value: { signatures: [{ label: sig, documentation: entry[3], parameters: params.map((p) => ({ label: p })) }], activeSignature: 0, activeParameter: Math.min(commas, Math.max(0, params.length - 1)) }, dispose() {} };
    },
  });
}

