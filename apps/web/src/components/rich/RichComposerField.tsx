/** 输入台与笔记编辑态共用的富文本输入壳：正文编辑器 + 格式条 + 附件区 + 工具行 + 动作区。
 *  两端只保留各自的事务（草稿 / 发送 / 取消保存），工具行的选图框、格式状态与标签 / 提及插入都在这里统一。 */
import { forwardRef, useImperativeHandle, useRef, useState, type ReactNode, type RefObject } from 'react';
import { RichEditor, type RichEditorHandle, type RichEditorProps } from './RichEditor.tsx';
import { RichFormatBar } from './RichFormatBar.tsx';
import { RichTools } from './RichTools.tsx';
import { INITIAL_FORMAT_STATE, type FormatCommand, type FormatState } from './richSelection.ts';

interface Props {
  editorRef: RefObject<RichEditorHandle | null>;
  /** 透传给 RichEditor（格式状态由壳内部同步给格式条） */
  editor: Omit<RichEditorProps, 'onFormatStateChange'>;
  formatBarClassName?: string;
  /** 底部工具行容器（如 composer-footer / memo-edit-bar） */
  footerClassName: string;
  /** 右侧动作区容器（如 composer-actions / memo-edit-actions） */
  actionsClassName: string;
  /** 工具行上方挂载的提示（如编辑失败） */
  notice?: ReactNode;
  /** 底栏最左侧的提示（如超长警报） */
  leading?: ReactNode;
  /** 工具行尾部追加的按钮（如输入台的时间胶囊） */
  toolExtras?: ReactNode;
  /** 提供后渲染隐藏选图框与图片按钮；选图后回传文件 */
  onAddFiles?: (files: FileList | File[]) => void;
  imageDisabled?: boolean;
  /** 右侧动作区（字数、取消、发送 / 保存） */
  actions: ReactNode;
  /** 格式条之后、底栏之前的区域（待发图片 / 编辑态附件） */
  children?: ReactNode;
}

export interface RichComposerFieldHandle {
  /** 发送 / 保存后收起输入框内联的格式条 */
  closeFormatBar: () => void;
}

export const RichComposerField = forwardRef<RichComposerFieldHandle, Props>(function RichComposerField(
  {
    editorRef,
    editor,
    formatBarClassName,
    footerClassName,
    actionsClassName,
    notice,
    leading,
    toolExtras,
    onAddFiles,
    imageDisabled = false,
    actions,
    children,
  },
  ref,
) {
  const [formatOpen, setFormatOpen] = useState(false);
  const [formatState, setFormatState] = useState<FormatState>(INITIAL_FORMAT_STATE);
  const fileRef = useRef<HTMLInputElement>(null);
  const exec = (cmd: FormatCommand) => editorRef.current?.exec(cmd);
  useImperativeHandle(ref, () => ({ closeFormatBar: () => setFormatOpen(false) }), []);

  return (
    <>
      <RichEditor ref={editorRef} {...editor} onFormatStateChange={setFormatState} />
      {formatOpen && (
        <RichFormatBar
          className={formatBarClassName}
          state={formatState}
          onExec={exec}
          onDivider={() => editorRef.current?.insertDivider()}
        />
      )}
      {children}
      {onAddFiles && (
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = e.target.files;
            if (files) onAddFiles(files);
            e.target.value = '';
          }}
        />
      )}
      {notice}
      <div className={footerClassName}>
        {leading}
        <RichTools
          state={formatState}
          formatOpen={formatOpen}
          onToggleFormat={() => setFormatOpen((v) => !v)}
          onExec={exec}
          onInsertTag={() => editorRef.current?.insertText('#', { spaceBefore: true })}
          onInsertMention={() => editorRef.current?.insertText('@', { spaceBefore: true })}
          onPickImage={onAddFiles ? () => fileRef.current?.click() : undefined}
          imageDisabled={imageDisabled}
        >
          {toolExtras}
        </RichTools>
        <div className={actionsClassName}>{actions}</div>
      </div>
    </>
  );
});
