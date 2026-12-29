import { test } from "node:test";
import assert from "node:assert/strict";
import { component, mount, settle } from "./helpers/vue-host.mjs";

test("同版本补丁、后台下载、校验失败与确认安装分别操作", async () => {
  const actions = [];
  const Card = component("components/settings/DesktopUpdateCard.vue", {});
  const ui = mount(Card, { current: "0.1.7", state: { status: "available", version: "0.1.7", total: 320000000, notes: "测试" },
    onAction: action => actions.push(action), onClose: () => actions.push("close") });
  try {
    assert.ok(ui.all().some(item => item.text === "有新的补丁"));
    await ui.click("立即更新");
    ui.props.state = { status: "downloading", received: 25, total: 100 };
    await settle();
    assert.equal(ui.all().find(item => item.type === "progress").props.value, 25);
    await ui.click("后台下载");
    await ui.click("取消下载");
    ui.props.state = { status: "failed", message: "校验失败" };
    await settle();
    assert.equal(ui.button("退出并安装"), undefined);
    await ui.click("重新下载");
    ui.props.state = { status: "ready" };
    await settle();
    await ui.click("稍后安装");
    await ui.click("退出并安装");
    assert.deepEqual(actions, ["download","close","cancel","download","close","install"]);
  } finally { ui.dispose(); }
});
