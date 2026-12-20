/**
 * src/pages/GroupInfoFormPage.tsx
 *
 * 建群表单步骤页：输入群名称与群简介，完成后交回给流程执行器。
 */

import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

export interface GroupInfoFormPageProps {
  initialName?: string;
  initialDescription?: string;
  onComplete: (value: { name: string; description?: string }) => void;
  onBack: () => void;
}

export default function GroupInfoFormPage({
  initialName = '',
  initialDescription = '',
  onComplete,
  onBack,
}: GroupInfoFormPageProps): React.ReactElement {
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);

  return (
    <View style={styles.container} testID="group-info-form-page">
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.link}>上一步</Text>
        </TouchableOpacity>
        <Text style={styles.title}>填写群信息</Text>
        <TouchableOpacity
          testID="group-form-submit"
          onPress={() =>
            onComplete({
              name: name.trim() || '新建群聊',
              description: description.trim() || undefined,
            })
          }
        >
          <Text style={styles.link}>创建</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.body}>
        <Text style={styles.label}>群名称</Text>
        <TextInput
          style={styles.input}
          testID="group-name-input"
          value={name}
          onChangeText={setName}
          placeholder="请输入群名称"
        />

        <Text style={styles.label}>群简介</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          testID="group-desc-input"
          value={description}
          onChangeText={setDescription}
          placeholder="选填：群简介"
          multiline
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E8E9EC',
  },
  title: { fontSize: 16, fontWeight: '700', color: '#1A1A1A' },
  link: { fontSize: 14, color: '#1677FF', fontWeight: '600' },
  body: { padding: 16 },
  label: { fontSize: 13, color: '#666666', marginBottom: 6, marginTop: 12 },
  input: {
    borderWidth: 1,
    borderColor: '#E0E2E6',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
});
