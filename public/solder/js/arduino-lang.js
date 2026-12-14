// Arduino API completions and hover help for the editor.
const API = [
  ['pinMode', 'pinMode(${1:pin}, ${2|OUTPUT,INPUT,INPUT_PULLUP|})', 'Sets a pin as an input or output.'],
  ['digitalWrite', 'digitalWrite(${1:pin}, ${2|HIGH,LOW|})', 'Sets a digital pin HIGH or LOW.'],
  ['digitalRead', 'digitalRead(${1:pin})', 'Reads a digital pin. Returns HIGH or LOW.'],
  ['analogRead', 'analogRead(${1:A0})', 'Reads an analog pin. Returns 0-1023 on most AVR boards.'],
  ['analogWrite', 'analogWrite(${1:pin}, ${2:value})', 'PWM output, 0-255, on pins marked ~.'],
  ['analogReference', 'analogReference(${1|DEFAULT,INTERNAL,EXTERNAL|})', 'Sets the reference voltage for analogRead.'],
  ['delay', 'delay(${1:ms})', 'Pauses for the given milliseconds.'],
  ['delayMicroseconds', 'delayMicroseconds(${1:us})', 'Pauses for the given microseconds.'],
  ['millis', 'millis()', 'Milliseconds since the board started (unsigned long).'],
  ['micros', 'micros()', 'Microseconds since the board started (unsigned long).'],
  ['map', 'map(${1:value}, ${2:fromLow}, ${3:fromHigh}, ${4:toLow}, ${5:toHigh})', 'Re-maps a number from one range to another.'],
  ['constrain', 'constrain(${1:x}, ${2:low}, ${3:high})', 'Limits a number to a range.'],
  ['min', 'min(${1:a}, ${2:b})', 'The smaller of two numbers.'],
  ['max', 'max(${1:a}, ${2:b})', 'The larger of two numbers.'],
  ['abs', 'abs(${1:x})', 'Absolute value.'],
  ['random', 'random(${1:min}, ${2:max})', 'A pseudo-random number from min up to max-1.'],
  ['randomSeed', 'randomSeed(${1:analogRead(A0)})', 'Seeds the random number generator.'],
  ['tone', 'tone(${1:pin}, ${2:frequency}, ${3:duration})', 'Plays a square wave on a pin.'],
  ['noTone', 'noTone(${1:pin})', 'Stops tone().'],
  ['pulseIn', 'pulseIn(${1:pin}, ${2|HIGH,LOW|}, ${3:timeout})', 'Measures a pulse length in microseconds.'],
  ['shiftOut', 'shiftOut(${1:dataPin}, ${2:clockPin}, ${3|MSBFIRST,LSBFIRST|}, ${4:value})', 'Shifts out a byte one bit at a time.'],
  ['attachInterrupt', 'attachInterrupt(digitalPinToInterrupt(${1:pin}), ${2:isr}, ${3|CHANGE,RISING,FALLING,LOW|})', 'Runs a function when a pin changes.'],
  ['detachInterrupt', 'detachInterrupt(digitalPinToInterrupt(${1:pin}))', 'Turns off an interrupt.'],
  ['bitRead', 'bitRead(${1:x}, ${2:n})', 'Reads bit n of x.'],
  ['bitWrite', 'bitWrite(${1:x}, ${2:n}, ${3:b})', 'Writes bit n of x.'],
  ['Serial.begin', 'Serial.begin(${1|9600,115200,57600,38400,19200|});', 'Opens the serial port at the given baud rate.'],
  ['Serial.print', 'Serial.print(${1:value});', 'Prints to the serial port without a new line.'],
  ['Serial.println', 'Serial.println(${1:value});', 'Prints to the serial port and ends the line.'],
  ['Serial.available', 'Serial.available()', 'Number of bytes waiting to be read.'],
  ['Serial.read', 'Serial.read()', 'Reads one byte, or -1 if none.'],
  ['Serial.readStringUntil', "Serial.readStringUntil('${1:\\n}')", 'Reads characters into a String until the terminator.'],
  ['Serial.parseInt', 'Serial.parseInt()', 'Reads the next whole number from serial.'],
  ['Serial.write', 'Serial.write(${1:byte});', 'Writes raw bytes.'],
];
const SNIPPETS = [
  ['setup/loop', 'void setup() {\n\t$1\n}\n\nvoid loop() {\n\t$0\n}', 'Empty sketch.'],
  ['every N ms', 'static unsigned long last${1:Tick} = 0;\nif (millis() - last${1:Tick} >= ${2:1000}) {\n\tlast${1:Tick} = millis();\n\t$0\n}', 'Run code on a timer without delay().'],
];
const WORDS = ['HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'LED_BUILTIN', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'true', 'false', 'byte', 'boolean', 'String', 'unsigned long', 'uint8_t', 'uint16_t', 'uint32_t', 'PROGMEM', 'F()'];

export function registerArduino(monaco) {
  monaco.languages.registerCompletionItemProvider('cpp', {
    triggerCharacters: ['.'],
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const line = model.getLineContent(position.lineNumber).slice(0, position.column - 1);
      const dotted = /Serial\.\w*$/.test(line);
      const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
      const K = monaco.languages.CompletionItemKind;
      const rule = monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet;
      const items = [];
      for (const [label, insert, doc] of API) {
        const isSerial = label.startsWith('Serial.');
        if (dotted && !isSerial) continue;
        items.push({ label: dotted ? label.slice(7) : label, kind: K.Function, insertText: dotted ? insert.slice(7) : insert, insertTextRules: rule, documentation: doc, range, detail: 'Arduino' });
      }
      if (!dotted) {
        for (const [label, insert, doc] of SNIPPETS) items.push({ label, kind: K.Snippet, insertText: insert, insertTextRules: rule, documentation: doc, range });
        for (const w of WORDS) items.push({ label: w, kind: K.Constant, insertText: w, range });
      }
      return { suggestions: items };
    },
  });
  const docs = Object.fromEntries(API.map(([l, ins, d]) => [l.replace('Serial.', ''), `**${ins.replace(/\$\{\d+(:|\|)([^}|]*)[^}]*\}/g, '$2')}**\n\n${d}`]));
  monaco.languages.registerHoverProvider('cpp', {
    provideHover(model, position) {
      const w = model.getWordAtPosition(position);
      if (!w || !docs[w.word]) return null;
      return { contents: [{ value: docs[w.word] }] };
    },
  });
}
