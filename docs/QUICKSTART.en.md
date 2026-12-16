# Youxia for Windows

The interface is in Simplified Chinese. The phrases below match the buttons in the app. The Windows ZIP includes the runtime and license notices. Extract the entire archive before launching the unsigned executable. Use a trusted source and check the SHA-256 list first.

## Try a group of three

Run `.\Youxia.exe --demo` in PowerShell from the extracted folder. Choose **好友联机** (multiplayer) and **试试三人核对** (three-player demo). Pick a teammate in the dropdown and toggle **只看待核对** to hide matching entries. **查看分工清单** opens a preview of suggested actions. Nicknames and specific mod names are off by default. **复制清单** copies the text locally.

## Personalize the library

The half-circle button at the top right offers **跟随系统** (system), **浅色** (light) and **深色** (dark). Choose a grid or list under **全部游戏** (all games). These preferences stay with the active profile. Press `/` to search. Drag the recent games row, or focus a game and use the arrow keys. Open the control at the top right of the featured image to filter by group size and play style. Narrow windows move navigation to the bottom.

## Compare real games

1. Launch normally for automatic Steam library discovery. **读取本机游戏** switches back from the demo. To use one library without account playtime, run `.\Youxia.exe --steam "E:\SteamLibrary"` with your folder.
2. Open **好友联机 → 生成好友填表**. Choose the games you want to ask about and create the HTML file. Use **分享文件夹** to find it.
3. Send the file privately. A friend opens it in Edge or Chrome, enters a nickname and selects games manually or chooses their own Steam library. **一起核对模组** opts into mod details. Use **预览回执** to check the reply before returning its JSON file or text code. The code is not encrypted.
4. Under **导入清单**, open the reply, preview and save it. Select **联机准备** next to a game to check the group. For online play, open **分工清单** to decide who should update, install or confirm a version. Matching metadata cannot guarantee compatibility.

### Updating a reply

A new scan of the same library replaces its automatic results. Check manual choices separately. Generate a new HTML form after upgrading because older forms keep their original scan logic.

For an existing friend, **仅更新本次游戏** updates only games in the reply by default. Other records may be out of date. **整份替换** removes titles missing from the new list unless you keep them manually. Check the removal count before saving. If another window saved a newer roster, refresh and apply the change again.

## Review dependencies

Open **模组推荐** and search for `LookingGlass`. Click the title, then expand **前置核对**. Dependencies appear before the projects that require them. Follow a component to see its source, then return to the list. A difference between the author’s declared version and the catalog version needs review.

**一键下载** saves only the selected ZIP. It can download a real file even in demo mode. Dependencies are separate. Youxia never installs mods. Check the author’s instructions before making any changes to your game.

When the same package serves multiple games, each row refers to a specific game. Check the game name before using the local installation status.

## Local data

The app keeps its files under `%LOCALAPPDATA%\Youxia`. The `profiles` and `demo` folders hold separate preferences and rosters. Downloads and exports use shared `downloads` and `shares` folders. Deleting the app does not remove them. Close the app and wait for any downloads to finish before upgrading. Extract each new build to a fresh folder.

Use the demo for screenshots. Keep your private app URL, Steam account data, replies and local paths out of public reports. For issues, include your Windows version, Youxia version, steps to reproduce and expected result.

## Browser groups

Visit https://lcarus153.github.io/Youxia/play/ to pick installed games by hand. Invite friends and open their private reply links in the browser where you started the group. Groups stay in that browser and expire after seven days. Links can be decoded. Desktop codes are separate. The optional link offered after copying or downloading a desktop reply opens a new group without carrying over your data.
