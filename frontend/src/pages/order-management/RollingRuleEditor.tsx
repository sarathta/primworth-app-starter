import { DecisionGraph, JdmConfigProvider, type DecisionGraphType } from '@gorules/jdm-editor';
import '@gorules/jdm-editor/dist/style.css';

interface RollingRuleEditorProps {
  value: DecisionGraphType;
  onChange: (value: DecisionGraphType) => void;
}

export default function RollingRuleEditor({ value, onChange }: RollingRuleEditorProps) {
  return (
    <JdmConfigProvider>
      <DecisionGraph value={value} onChange={onChange} />
    </JdmConfigProvider>
  );
}
