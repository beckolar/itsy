import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
import { formatWhen } from '@/lib/rules';
import { useColors } from '@/lib/theme';
import { Button } from './ui';

/** Picks any future date and time. Native pickers on phones, a text box on the web. */
export function DatePick({ value, onChange, now }: { value: number | null; onChange: (t: number) => void; now: number }) {
  const c = useColors();
  const start = new Date(value ?? now + 86_400_000);
  const [text, setText] = useState('');

  if (Platform.OS === 'ios') {
    return (
      <View style={{ gap: 8 }}>
        <DateTimePicker
          value={start}
          mode="datetime"
          display="inline"
          minimumDate={new Date(now)}
          onChange={(_: DateTimePickerEvent, d?: Date) => d && onChange(+d)}
          accentColor={c.violet}
        />
      </View>
    );
  }

  if (Platform.OS === 'android') {
    const open = () =>
      DateTimePickerAndroid.open({
        value: start,
        mode: 'date',
        minimumDate: new Date(now),
        onChange: (e, d) => {
          if (e.type !== 'set' || !d) return;
          DateTimePickerAndroid.open({
            value: d,
            mode: 'time',
            onChange: (e2, t) => e2.type === 'set' && t && onChange(+t),
          });
        },
      });
    return <Button kind="outline" title={value ? formatWhen(value) : 'Choose date and time'} onPress={open} />;
  }

  return (
    <TextInput
      value={text}
      placeholder="2027-06-30 20:00"
      placeholderTextColor={c.quiet}
      onChangeText={(t) => {
        setText(t);
        const d = new Date(t.replace(' ', 'T'));
        if (!Number.isNaN(+d)) onChange(+d);
      }}
      style={{ borderWidth: 1.5, borderColor: c.line, borderRadius: 14, padding: 12, fontSize: 16, color: c.ink, backgroundColor: c.card }}
      accessibilityLabel="Date and time, year-month-day hours:minutes"
    />
  );
}
