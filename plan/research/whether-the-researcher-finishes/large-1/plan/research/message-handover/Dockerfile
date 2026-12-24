# Test rig: LazyFS (drops writes not yet fsynced), Mosquitto 2.1.4, CouchDB 3.5, Python.
FROM couchdb:3.5
RUN apt-get update && apt-get install -y --no-install-recommends \
      g++ cmake make git ca-certificates curl libfuse3-dev fuse3 \
      python3 python3-pip libsqlite3-dev libcjson-dev
RUN pip install --break-system-packages paho-mqtt==2.1.0

RUN git clone https://github.com/dsrhaslab/lazyfs.git /opt/lazyfs \
 && cd /opt/lazyfs && git checkout 3edad01aa936b81fed9bd64e47e725fc5ef6c977 \
 && cd libs/libpcache && ./build.sh && cd ../../lazyfs && ./build.sh

RUN mkdir /opt/mq && cd /opt/mq \
 && curl -fsSL https://mosquitto.org/files/source/mosquitto-2.1.4.tar.gz | tar xz \
 && cd mosquitto-2.1.4 \
 && cmake -B build -DWITH_DOCS=OFF -DWITH_TLS=OFF -DWITH_TLS_PSK=OFF -DWITH_WEBSOCKETS=OFF \
      -DWITH_HTTP_API=OFF -DWITH_CTRL_SHELL=OFF -DWITH_TESTS=OFF -DWITH_LTO=OFF -DWITH_PIC=ON \
 && cmake --build build -j8 && cmake --install build && ldconfig
