# RepoKnot

[**Make your knot**](https://davidjeonkr.github.io/repoknot/) · English / 한국어 · No sign-in or installation

Turn your public GitHub repositories into a piece of generative art. Enter a username, or choose **Compare two** to see two knots on one card and find the primary languages the samples share.

[![Sample RepoKnot card for the fictional orbit.demo account, with a blue and violet knot and the Explorer pattern](preview.png)](https://davidjeonkr.github.io/repoknot/)

**Save PNG** for a post or **Save SVG** for a profile README. Both are snapshots. **Copy link** puts the username or pair of usernames in the URL fragment. Opening that link looks up the public repositories again, so the result can change after the next push.

## What shapes the knot?

The browser makes one anonymous [GitHub API request](https://docs.github.com/en/rest/repos/repos#list-repositories-for-a-user) per account. It checks up to 100 personally owned public repositories, most recently pushed first, then skips forks and repositories named after the account. That last rule is a shortcut for profile READMEs and can exclude a real project with the same name.

The username, repository names, primary languages, creation times and last pushes seed the drawing. The same inputs produce the same knot. The pattern label is separate: [six ordered rules](analysis.mjs) describe the sample. For example, **First Signal** means fewer than three repositories qualified. Each result shows examples and links to the repositories behind it.

The sample misses private and organization work, secondary languages and any repositories beyond the first page. Pushes may come from collaborators or bots. These are not skill, personality or compatibility scores.

## Run locally

No build step or packages. From this directory, run:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [localhost:8000](http://127.0.0.1:8000/). The samples use fictional data. Live results require access to `api.github.com` and are subject to [GitHub's anonymous rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

Run the offline tests with Node.js 20 or newer:

```sh
node --test
```

Made by [ZeroJ](https://github.com/DavidJeonKr). Independent project, not affiliated with GitHub. [MIT license](LICENSE).
