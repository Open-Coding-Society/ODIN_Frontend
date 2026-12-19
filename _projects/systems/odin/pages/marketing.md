---
layout: projects/odin/site
permalink: /marketing/
---

<!-- markdownlint-capture -->
<!-- markdownlint-disable -->
<div class="odin__opening odin__opening--page">
  <div class="ocs__stack">
    <p class="ocs__badge" data-odin-if="sections.intro.kicker" data-odin-text="sections.intro.kicker"></p>
    <h1 data-odin-text="sections.intro.title"></h1>
    <p class="ocs__lead" data-odin-text="sections.intro.text"></p>
  </div>
  <figure>
    <img class="ocs__image-frame" data-odin-src="sections.intro.image" data-odin-alt="sections.intro.image_alt">
  </figure>
</div>
<section class="odin__section" aria-labelledby="odin-audience">
  <h2 id="odin-audience" data-odin-text="sections.audience.title"></h2>
  <ul class="ocs__entity-list" data-odin-each="sections.audience.items">
    <template>
      <li>
        <h3 data-odin-text="item.title"></h3>
        <p data-odin-text="item.text"></p>
      </li>
    </template>
  </ul>
</section>
<section class="odin__section" aria-labelledby="odin-message">
  <h2 id="odin-message" data-odin-text="sections.message.title"></h2>
  <div class="ocs__stack odin__prose" data-odin-paragraphs="sections.message.text"></div>
</section>
<section class="odin__section" aria-labelledby="odin-pillars">
  <h2 id="odin-pillars" data-odin-text="sections.pillars.title"></h2>
  <dl class="ocs__facts" data-odin-each="sections.pillars.items">
    <template>
      <div>
        <dt data-odin-text="item.title"></dt>
        <dd data-odin-text="item.text"></dd>
      </div>
    </template>
  </dl>
</section>
<section class="odin__section" aria-labelledby="odin-channels">
  <h2 id="odin-channels" data-odin-text="sections.channels.title"></h2>
  <ul class="ocs__entity-list" data-odin-each="sections.channels.items">
    <template>
      <li>
        <h3 data-odin-text="item.title"></h3>
        <p data-odin-text="item.text"></p>
      </li>
    </template>
  </ul>
</section>
<section class="odin__section" aria-labelledby="odin-funnel">
  <h2 id="odin-funnel" data-odin-text="sections.funnel.title"></h2>
  <p class="odin__prose" data-odin-if="sections.funnel.text" data-odin-text="sections.funnel.text"></p>
  <ol class="odin__steps odin__steps--row odin__funnel" data-odin-each="sections.funnel.items">
    <template>
      <li>
        <h3 data-odin-text="item.title"></h3>
        <p data-odin-text="item.text"></p>
      </li>
    </template>
  </ol>
</section>
<section class="odin__section" aria-labelledby="odin-metrics">
  <h2 id="odin-metrics" data-odin-text="sections.metrics.title"></h2>
  <dl class="ocs__facts" data-odin-each="sections.metrics.items">
    <template>
      <div>
        <dt data-odin-text="item.title"></dt>
        <dd data-odin-text="item.text"></dd>
      </div>
    </template>
  </dl>
  <p class="ocs__links" data-odin-if="pages.contact.menu"><a class="ocs__btn" data-odin-route="pages.contact.name" data-odin-text="pages.contact.menu"></a></p>
</section>
<!-- markdownlint-restore -->
