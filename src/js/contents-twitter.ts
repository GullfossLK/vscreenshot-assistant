/*
 *  Copyright 2021 qitoi
 *
 *  Licensed under the Apache License, Version 2.0 (the "License");
 *  you may not use this file except in compliance with the License.
 *  You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 *
 *  Modified 2026-12-19: Attach files directly to the X compose dialog.
 */

import { ImageDataUrl } from './libs/types';
import { convertScreenshotToFile } from './libs/data-url';
import { MessageServer } from './messages/server';

const TAG = '[VScreenshot]';
const FILE_INPUT = '[role="dialog"] input[type="file"]';
const EDITOR = 'textarea, [contenteditable="true"], [role="textbox"]';
const MAX_RETRIES = 20;
const INTERVAL_MS = 500;

console.info(TAG, 'X 添付スクリプトを読み込みました');

new MessageServer()
    .handle('attach-screenshot', async request => {
        // メッセージへの応答と、投稿画面の描画待ちを分ける。
        console.info(TAG, '画像を受信しました', request.images.length);
        try {
            pasteScreenshot(request.images);
        }
        catch (error) {
            console.error(TAG, '画像の準備に失敗しました', error);
        }
    })
    .listen();

function pasteScreenshot(images: ImageDataUrl[]): void {
    const files = images.map(image => convertScreenshotToFile(image));
    if (files.length === 0) {
        console.warn(TAG, '画像がありません');
        return;
    }

    let retries = 0;
    const tryAttach = (): void => {
        // ファイル入力自体が非表示なのは正常。親の投稿ダイアログで判定する。
        const inputs = Array.from(document.querySelectorAll<HTMLInputElement>(FILE_INPUT));
        const targets = inputs.filter(input => {
            const dialog = input.closest('[role="dialog"]');
            return dialog !== null && dialog.getClientRects().length > 0
                && !dialog.closest('[aria-hidden="true"], [inert]')
                && !!dialog.querySelector(EDITOR)
                && !input.matches(':disabled')
                && (!input.accept || /image\/|\.(png|jpe?g|gif|webp)\b/i.test(input.accept));
        });

        const input = targets[0];
        if (!input || targets.length !== 1) {
            if (retries < MAX_RETRIES) {
                retries++;
                window.setTimeout(tryAttach, INTERVAL_MS);
            }
            else {
                console.warn(TAG, '添付先を特定できません', {
                    matched: inputs.length, eligible: targets.length,
                });
            }
            return;
        }

        if (input.files && input.files.length > 0) {
            console.warn(TAG, '選択済みのファイルがあるため中止しました');
            return;
        }
        if (files.length > 1 && !input.multiple) {
            console.warn(TAG, '複数選択に非対応です。1枚で試してください');
            return;
        }

        // 通知後の自動再試行は重複添付につながるため行わない。
        try {
            const transfer = new DataTransfer();
            for (const file of files) {
                transfer.items.add(file);
            }
            input.files = transfer.files;
            if (!input.files || input.files.length !== files.length) {
                console.warn(TAG, 'ファイルの設定に失敗しました');
                return;
            }
            input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            console.info(TAG, '添付イベントを送信しました。プレビューを確認してください', files.length);
        }
        catch (error) {
            console.error(TAG, '添付処理に失敗しました', error);
        }
    };
    tryAttach();
}
