# TikTok LIVE Studio Protocol

Technical reference for the TikTok Webcast API used by LIVE Studio for Linux.

## Client identity

Every webcast request carries these query parameters:

| Parameter | Value |
|---|---|
| `aid` | `8311` |
| `app_name` | `tiktok_live_studio` |
| `channel` | `studio` |
| `device_platform` | `mac` or `windows` |
| `version_code` | `1.38.0` |
| `webcast_sdk_version` | `1380` (the version with the dots removed) |
| `live_mode` | `6` (LIVE Studio room mode) |
| `language`, `app_language`, `webcast_language` | UI language, for example `en` |
| `device_id`, `install_id` | From device registration, or `0` |
| `priority_region` | The user's region, when known |
| `timezone_name` | IANA time zone |
| `screen_width`, `screen_height`, `browser_*` | Renderer details |

Headers:

| Header | Value |
|---|---|
| `content-type` | `application/x-www-form-urlencoded; charset=UTF-8` |
| `sdk_aid` | `8311` |
| `x-ss-stub` | Lowercase hex MD5 of the request body (POST, PUT, and PATCH only) |
| `x-tt-store-region` | The user's region, when known |

The base URL is `https://webcast.tiktokv.com`.

## Regional hosts

A logged-in session only works on the webcast hosts of the account's data center (IDC). US accounts run on separate infrastructure under `*.tiktokv.us`.

The app reads the IDC from the `tt-target-idc` or `store-idc` cookie that TikTok sets at login and maps it:

| IDC | Webcast host |
|---|---|
| `useast5` (TTP) | `webcast16-normal-useast5.tiktokv.us` |
| `useast8` | `webcast16-normal-useast8.tiktokv.us` |
| `alisg` | `webcast16-normal-c-alisg.tiktokv.com` |
| `useast1a` (`maliva`) | `webcast16-normal-c-useast1a.tiktokv.com` |
| `no1a` (`ie`, `useast2a`) | `webcast16-normal-no1a.tiktokv.eu` |

If that host doesn't accept the session, the app tries the other hosts with the `create_info` precheck and keeps the first one that recognizes the login. To force a host, set `webcastHost` in the settings file.

## Login

The app opens `https://www.tiktok.com/login` for the user to sign in on TikTok's own page. After login, the `.tiktok.com` cookies are sent to the API as an explicit `Cookie` header.

Without a session, the API answers with `status_code` `20003` (`User doesn't login`).

## Start and run a LIVE

1. `GET /webcast/room/create_info/?live_studio=1`

   Precheck: permission flags, the default title, and the topic. If `status_code` isn't `0`, `data.prompts` or `data.message` explains why.

2. `POST /webcast/room/create/` (form body)

   | Field | Value |
   |---|---|
   | `title` | Your title |
   | `live_studio` | `1` |
   | `gen_replay` | `true` |
   | `chat_auth`, `gift_auth` | `1` (on; `2` is off) |
   | `chat_l2` | `1` (hide spam) |
   | `star_comment_switch` | `true` |
   | `cover_uri` | Empty string |
   | `close_room_when_close_stream` | `false` |
   | `hashtag_id` | Topic ID, or `0` |
   | `game_tag_id` | Game ID, or `0` |
   | `multi_stream_scene` | `0` |
   | `multi_stream_source` | `1` for vertical, `0` for horizontal |

   In the response, `data.stream_url.rtmp_push_url` is the RTMP push URL. OBS needs it split at the last `/`: everything up to and including it is the server, and the rest (including any query string) is the stream key.

   Status codes: `10018` (punished), `2403`, `30005` (hold living), `30011` (illegal avatar).

3. `POST /webcast/room/ping/anchor/` every 5 seconds (form body `status`, `room_id`, `stream_id`)

   `room_id` comes from `data.living_room_attrs.room_id_str`, and `stream_id` from `data.stream_id_str`. `status` is the anchor's state:

   | `status` | Meaning |
   |---|---|
   | `0` | default |
   | `1` | prepare (room created, stream not yet up) |
   | `2` | living |
   | `3` | pause |
   | `4` | finish |

   Response `status_code` values: `4003150` means the room is LIVE, `30003` means it has finished, and `30003001` means another device finished it.

4. To end the LIVE, stop the stream and send one last ping with `status=4`.
