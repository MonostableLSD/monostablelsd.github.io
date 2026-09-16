---
title: <% JSON.stringify(tp.file.title) %>
date: <% tp.date.now("YYYY-MM-DD HH:mm:ss") %>
updated: <% tp.date.now("YYYY-MM-DD HH:mm:ss") %>
abbrlink: <% Array.from(crypto.getRandomValues(new Uint8Array(4)), n => n.toString(16).padStart(2, "0")).join("") %>
description: ""
categories:
  - 嵌入式软件
tags: []
status: draft
published: false
sensitive: false
mathjax: false
---

## 想解决的问题

<% tp.file.cursor() %>

## 过程记录


## 结论
