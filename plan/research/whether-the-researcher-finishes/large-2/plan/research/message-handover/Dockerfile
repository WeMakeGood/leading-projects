FROM couchdb:3
USER root
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 python3-pip fuse3 libfuse3-dev g++ cmake make git pkg-config ca-certificates curl procps
RUN pip install --break-system-packages nats-py
# LazyFS: a filesystem that can forget everything not yet fsynced, which is what a power cut does
RUN git clone --depth 1 https://github.com/dsrhaslab/lazyfs /opt/lazyfs \
 && cd /opt/lazyfs/libs/libpcache && ./build.sh \
 && cd /opt/lazyfs/lazyfs && ./build.sh
RUN echo user_allow_other >> /etc/fuse.conf
COPY --from=nats:2 /nats-server /usr/local/bin/nats-server
WORKDIR /rig
ENTRYPOINT []
