# A clean Linux machine with only Claude Code's native install on it.
# debian:bookworm-slim ships no Node and no Python; curl and ca-certificates
# are added only because the documented install command needs them.
FROM debian:bookworm-slim
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends curl ca-certificates file >/dev/null && rm -rf /var/lib/apt/lists/*
RUN useradd -m user
USER user
WORKDIR /home/user
RUN curl -fsSL https://claude.ai/install.sh | bash
ENV PATH=/home/user/.local/bin:$PATH
COPY --chown=user probe.sh /home/user/probe.sh
COPY --chown=user probe-plugin /home/user/probe-plugin
CMD ["sh", "/home/user/probe.sh"]
